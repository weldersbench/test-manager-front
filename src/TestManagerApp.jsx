// Versão Refatorada

import React, { useState, useEffect, useCallback } from 'react';

// --- CONFIGURAÇÃO E CONSTANTES ---

// URL base da sua API Spring Boot (Rodando no IntelliJ, porta 8080)
const API_BASE_URL = 'https://manage-test-26vm.onrender.com/api'; 

// Status de Execução (devem corresponder ao Enum StatusExecucao no Java)
const STATUS = {
  PENDENTE: 'PENDENTE',
  PASSOU: 'PASSOU',
  FALHOU: 'FALHOU',
};

// --- FUNÇÃO AUXILIAR PARA REQUISIÇÕES (Usando FETCH nativo) ---
// Função robusta que lida com erros HTTP, modo CORS e tenta reconectar
const fetchWithRetry = async (url, options, retries = 3) => {
    for (let i = 0; i < retries; i++) {
        try {
            const defaultHeaders = {
                'Content-Type': 'application/json',
            };
            
            // Certifica-se de que o modo CORS está ativo para comunicação com a porta 8080
            const response = await fetch(url, {
                mode: 'cors', 
                ...options,
                headers: { ...defaultHeaders, ...options.headers },
            });

            if (!response.ok) {
                let errorData = {};
                try {
                    // Tenta ler o JSON de erro do Spring Boot
                    const text = await response.text();
                    errorData = text ? JSON.parse(text) : { message: `Erro HTTP ${response.status}: Falha ao processar requisição.` };
                } catch (e) {
                    errorData = { message: `Erro HTTP ${response.status}: Falha ao processar requisição.` };
                }
                
                // Lança um erro com a mensagem do servidor
                const error = new Error(errorData.message || errorData.error || `Erro HTTP ${response.status}`);
                throw error;
            }

            // Retorna o JSON da resposta
            const text = await response.text();
            return text ? JSON.parse(text) : {};

        } catch (error) {
            // Apenas retenta se o erro for de conexão ou do servidor (status 5xx)
            if (i < retries - 1 && (!error.response || error.response.status >= 500)) {
                console.warn(`Tentativa de Retry ${i + 1} para ${url}. Esperando ${1000 * (2 ** i)}ms...`);
                await new Promise(resolve => setTimeout(resolve, 1000 * (2 ** i)));
            } else {
                throw error;
            }
        }
    }
    throw new Error("Falha na requisição após várias tentativas.");
};


// --- COMPONENTES AUXILIARES (Definidos no topo para evitar ReferenceError) ---

/**
 * Componente que representa o Card de Execução de um único Cenário de Teste.
 */
const CardCenarioExecucao = ({ execucao, onUpdateStatus }) => {
  const [observacao, setObservacao] = useState(execucao.observacao || '');
  const [isExpanded, setIsExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  
  const cenario = execucao; 

  const handleUpdate = async (newStatus) => {
    if (newStatus === STATUS.FALHOU && !observacao.trim()) {
      setMessage('Atenção: A observação é obrigatória para testes NOK.');
      return;
    }
    
    setLoading(true);
    setMessage('');
    
    try {
        await onUpdateStatus(cenario.id, newStatus, observacao);
        setMessage(newStatus === STATUS.PASSOU ? 'Status atualizado para OK.' : 'Status atualizado para NOK.');
    } catch (error) {
        console.error("Erro ao atualizar status:", error);
        const errorMessage = error.message || 'Erro ao salvar no back-end. Verifique o console.';
        setMessage(errorMessage);
    } finally {
        setLoading(false);
    }
  };

  const getStatusClasses = (status) => {
    switch (status) {
      case STATUS.PASSOU: return 'bg-green-100 text-green-800 border-green-400';
      case STATUS.FALHOU: return 'bg-red-100 text-red-800 border-red-400';
      default: return 'bg-yellow-100 text-yellow-800 border-yellow-400';
    }
  };
  
  const statusLabel = {
      [STATUS.PASSOU]: 'OK (Passou)',
      [STATUS.FALHOU]: 'NOK (Falhou)',
      [STATUS.PENDENTE]: 'Pendente',
  }[cenario.status];

  return (
    <div className={`p-4 mb-4 rounded-lg shadow-lg border-l-4 ${getStatusClasses(cenario.status)} transition-all duration-300`}>
      <div className="flex justify-between items-start cursor-pointer" onClick={() => setIsExpanded(!isExpanded)}>
        <div>
          <h3 className="text-xl font-bold text-gray-800">{cenario.idCenario} - {cenario.tituloCenario}</h3>
          <span className={`inline-block px-3 py-1 text-sm font-semibold rounded-full mt-1 ${getStatusClasses(cenario.status)}`}>
            {statusLabel}
          </span>
          <span className="text-xs text-gray-500 ml-3">Pacote: {cenario.pacoteCenario}</span>
        </div>
        <button className="text-gray-600 font-semibold text-lg">
          {isExpanded ? '▲ Fechar' : '▼ Detalhes'}
        </button>
      </div>

      {isExpanded && (
        <div className="mt-4 border-t pt-4 border-gray-300">
          <h4 className="font-semibold text-lg mb-2 text-gray-700">Pré-Condição:</h4>
          <p className="mb-4 text-gray-600 italic">{cenario.preCondicao}</p>

          <h4 className="font-semibold text-lg mb-2 text-gray-700">Passos/Instruções:</h4>
          <ol className="list-decimal list-inside space-y-1 text-gray-600 mb-4 bg-gray-50 p-3 rounded">
            {cenario.passos && cenario.passos.map((passo, index) => (
              <li key={index}>{passo}</li>
            ))}
          </ol>

          <h4 className="font-semibold text-lg mb-2 text-gray-700">Registro do QA:</h4>
          
          <textarea
            value={observacao}
            onChange={(e) => {setObservacao(e.target.value); setMessage('');}}
            rows="3"
                            placeholder="Observações (Obrigatório se NOK/Falhou)"
                            className="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 mb-3 resize-none"
                            disabled={loading}
          />
          
          {message && <p className={`text-sm mb-3 ${message.includes('Atenção') || message.includes('Erro') ? 'text-red-600' : 'text-green-600'}`}>{message}</p>}

          <div className="flex space-x-4">
            <button
              onClick={() => handleUpdate(STATUS.PASSOU)}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg shadow transition-colors duration-200 disabled:opacity-50"
              disabled={loading}
            >
              {loading ? 'Salvando...' : '✅ OK (Passou)'}
            </button>
            <button
              onClick={() => handleUpdate(STATUS.FALHOU)}
              className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-lg shadow transition-colors duration-200 disabled:opacity-50"
              disabled={loading}
            >
              {loading ? 'Salvando...' : '❌ NOK (Falhou)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const PlanoExecucao = ({ demanda, execucoes, onUpdateStatus, onReturn, onExecutionsUpdated }) => {
  const total = execucoes.length;
  const passed = execucoes.filter(e => e.status === STATUS.PASSOU).length;
  const failed = execucoes.filter(e => e.status === STATUS.FALHOU).length;
  const pending = total - passed - failed;

  const handleStatusUpdate = async (execucaoId, newStatus, observacao) => {
      try {
          await onUpdateStatus(execucaoId, newStatus, observacao);
          await onExecutionsUpdated(demanda.id);
      } catch (error) {
          throw error; 
      }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-2xl min-h-[80vh] w-full max-w-4xl mx-auto">
      <button 
        onClick={onReturn}
        className="text-blue-600 hover:text-blue-800 mb-4 flex items-center font-semibold"
      >
        &larr; Voltar para Demandas
      </button>

      <h2 className="text-3xl font-extrabold text-gray-800 border-b pb-3 mb-6">
        Plano de Execução - {demanda.terminal} ({demanda.titulo})
      </h2>
      <p className="text-lg text-gray-600 mb-4 italic">Versão: {demanda.versao}</p>

      <div className="grid grid-cols-4 gap-4 text-center mb-8 bg-gray-50 p-4 rounded-lg shadow-inner">
        <div className="p-3 bg-white rounded-lg border">
          <p className="text-3xl font-bold text-gray-800">{total}</p>
          <p className="text-sm text-gray-500">Total</p>
        </div>
        <div className="p-3 bg-white rounded-lg border">
          <p className="text-3xl font-bold text-green-600">{passed}</p>
          <p className="text-sm text-gray-500">OK (Passou)</p>
        </div>
        <div className="p-3 bg-white rounded-lg border">
          <p className="text-3xl font-bold text-red-600">{failed}</p>
          <p className="text-sm text-gray-500">NOK (Falhou)</p>
        </div>
         <div className="p-3 bg-white rounded-lg border">
          <p className="text-3xl font-bold text-yellow-600">{pending}</p>
          <p className="text-sm text-gray-500">Pendente</p>
        </div>
      </div>

      <div className="space-y-4">
        {execucoes.length === 0 ? (
             <p className="text-center p-8 text-gray-500 italic">
                Nenhum cenário de execução encontrado para esta demanda.
            </p>
        ) : (
            execucoes.map(execucao => (
                <CardCenarioExecucao 
                    key={execucao.id} 
                    execucao={execucao} 
                    onUpdateStatus={handleStatusUpdate}
                />
            ))
        )}
      </div>

    </div>
  );
};

/**
 * Componente que exibe e gerencia o resumo de uma única Demanda.
 */
const DemandCard = ({ demanda, execucoes, onViewExecution }) => {
    
    const getExecutionSummary = useCallback((demandaId) => {
        const demandExecutions = execucoes.filter(e => e.demandaId === demandaId);
        const total = demandExecutions.length;
        const passed = demandExecutions.filter(e => e.status === STATUS.PASSOU).length;
        const failed = demandExecutions.filter(e => e.status === STATUS.FALHOU).length;
        const progress = total > 0 ? Math.round(((passed + failed) / total) * 100) : 0;
        
        const isReady = demandExecutions.length > 0;
        
        return { total, passed, failed, progress, isReady };
    }, [execucoes]);
    
    // O totalCenarios vem do Back-end no DemandaResponse
    const totalCenarios = demanda.totalCenarios || 0; 
    const summary = getExecutionSummary(demanda.id);

    return (
        <div className="bg-gray-50 p-5 rounded-xl shadow-md flex justify-between items-center transition-shadow hover:shadow-lg">
            <div>
                <h3 className="text-2xl font-bold text-blue-600">
                    {demanda.terminal} - {demanda.titulo} (v{demanda.versao})
                </h3>
                <p className="text-gray-700 mt-1">{demanda.descricao}</p>
                
                {summary.isReady && (
                    <div className="mt-3 text-sm">
                        <p className="font-semibold">Progresso: {summary.progress}%</p>
                        <div className="w-full bg-gray-200 rounded-full h-2.5 mt-1">
                            <div 
                                className="bg-blue-600 h-2.5 rounded-full transition-all duration-500" 
                                style={{ width: `${summary.progress}%` }}
                            ></div>
                        </div>
                        <p className="mt-2 text-gray-500">
                            {summary.passed} OK / {summary.failed} NOK / {summary.total} Total
                        </p>
                    </div>
                )}
            </div>
            
            <div className="flex flex-col space-y-2">
                <button
                    onClick={() => onViewExecution(demanda)}
                    className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-lg shadow-md hover:bg-indigo-700 transition-colors"
                >
                    Ver Execução ({totalCenarios} Cenários)
                </button>
            </div>
        </div>
    );
};


const CreateDemandModal = ({ onSave, onClose, pacotesDisponiveis }) => {
    const [terminal, setTerminal] = useState('');
    const [titulo, setTitulo] = useState('');
    const [versao, setVersao] = useState('');
    const [descricao, setDescricao] = useState('');
    const [selectedPackages, setSelectedPackages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const handleSubmit = async () => {
        if (!terminal.trim() || !titulo.trim() || !versao.trim() || selectedPackages.length === 0) {
            setMessage('Preencha Terminal, Título, Versão e selecione pelo menos um Pacote.');
            return;
        }
        setLoading(true);
        setMessage('');

        const requestData = {
            terminal: terminal.trim().toUpperCase(),
            titulo: titulo.trim(),
            versao: versao.trim(),
            descricao: descricao.trim(),
            pacotesSelecionados: selectedPackages,
        };

        try {
            const response = await onSave(requestData);
            
            const totalCenarios = response.pacotesGerados.reduce((sum, p) => sum + p.totalCenariosGerados, 0);
            setMessage(`Demanda criada com sucesso! Foram gerados ${totalCenarios} cenários.`);
            
            setLoading(false);
            setTimeout(onClose, 2000); 
        } catch (error) {
            setLoading(false);
            const errorMessage = error.message || 'Erro de comunicação com a API. Verifique os campos.';
            setMessage(errorMessage);
            console.error("Erro ao criar demanda:", error);
        }
    };

    return (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-md">
                <h3 className="text-2xl font-bold mb-4 border-b pb-2 text-gray-700">Criar Nova Demanda</h3>
                
                <div className="space-y-4 mb-6">
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Terminal (Ex: DX8000)</label>
                        <input
                            type="text"
                            value={terminal}
                            onChange={(e) => setTerminal(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500"
                            placeholder="Ex: DX8000"
                        />
                    </div>
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Título da Demanda (Ex: Teste de Middleware)</label>
                        <input
                            type="text"
                            value={titulo}
                            onChange={(e) => setTitulo(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500"
                            placeholder="Ex: Teste de Middleware"
                        />
                    </div>
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Versão da Aplicação (Ex: 2.1.0)</label>
                        <input
                            type="text"
                            value={versao}
                            onChange={(e) => setVersao(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500"
                            placeholder="Ex: 2.1.0"
                        />
                    </div>
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Descrição (Opcional)</label>
                        <textarea
                            value={descricao}
                            onChange={(e) => setDescricao(e.target.value)}
                            rows="2"
                            className="w-full p-2 border border-gray-300 rounded-lg resize-none"
                            placeholder="Breve descrição da mudança..."
                        />
                    </div>
                     <div>
                        <label className="block text-gray-700 font-semibold mb-1">Pacotes de Testes a Associar</label>
                        <div className="space-y-1 max-h-40 overflow-y-auto border p-2 rounded-lg bg-gray-50">
                            {pacotesDisponiveis.map(pacote => (
                                <label key={pacote} className="flex items-center space-x-2">
                                    <input
                                        type="checkbox"
                                        value={pacote}
                                        checked={selectedPackages.includes(pacote)}
                                        onChange={(e) => {
                                            if (e.target.checked) {
                                                setSelectedPackages([...selectedPackages, pacote]);
                                            } else {
                                                setSelectedPackages(selectedPackages.filter(p => p !== pacote));
                                            }
                                        }}
                                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                    />
                                    <span className="text-gray-800">{pacote}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>

                {message && <p className={`text-sm mb-3 ${message.includes('Atenção') || message.includes('Erro') ? 'text-red-600' : 'text-green-600'}`}>{message}</p>}

                <div className="flex justify-end space-x-3">
                    <button 
                        onClick={onClose} 
                        className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors"
                        disabled={loading}
                    >
                        Cancelar
                    </button>
                    <button 
                        onClick={handleSubmit} 
                        className="px-4 py-2 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-colors disabled:opacity-50"
                        disabled={loading}
                    >
                        {loading ? 'Criando...' : 'Criar Demanda'}
                    </button>
                </div>
            </div>
        </div>
    );
};


/**
 * Novo Componente: Formulário de Cadastro e Edição de Cenários
 */
const CenarioForm = ({ onSave, onCancel, cenarioToEdit }) => {
    const isEditing = !!cenarioToEdit;
    const [idCenario, setIdCenario] = useState(cenarioToEdit?.idCenario || '');
    const [titulo, setTitulo] = useState(cenarioToEdit?.titulo || '');
    const [pacote, setPacote] = useState(cenarioToEdit?.pacote || '');
    const [preCondicao, setPreCondicao] = useState(cenarioToEdit?.preCondicao || '');
    const [passoInput, setPassoInput] = useState('');
    // Os passos são um array de strings
    const [passos, setPassos] = useState(cenarioToEdit?.passos || ['']);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const handleAddPasso = () => {
        if (passoInput.trim()) {
            setPassos([...passos, passoInput.trim()]);
            setPassoInput('');
        }
    };

    const handleRemovePasso = (index) => {
        setPassos(passos.filter((_, i) => i !== index));
    };

    const handleSubmit = async () => {
        if (!idCenario.trim() || !titulo.trim() || !pacote.trim() || passos.length === 0 || (passos.length === 1 && !passos[0].trim())) {
            setMessage('Todos os campos obrigatórios (ID, Título, Pacote e pelo menos 1 Passo) devem ser preenchidos.');
            return;
        }
        setLoading(true);
        setMessage('');

        const requestData = {
            idCenario: idCenario.trim(),
            titulo: titulo.trim(),
            pacote: pacote.trim(),
            preCondicao: preCondicao.trim(),
            // Filtra passos vazios antes de enviar
            passos: passos.filter(p => p.trim() !== ''),
        };

        try {
            await onSave(cenarioToEdit?.id, requestData);
            setLoading(false);
            setMessage('Cenário salvo com sucesso!');
            setTimeout(onCancel, 1500);
        } catch (error) {
            setLoading(false);
            const errorMessage = error.message || 'Erro ao salvar no back-end.';
            setMessage(errorMessage);
            console.error("Erro ao salvar cenário:", error);
        }
    };

    return (
        <div className="bg-white p-6 rounded-lg shadow-2xl w-full max-w-4xl mx-auto mt-4">
            <h2 className="text-2xl font-extrabold text-gray-800 border-b pb-2 mb-4">
                {isEditing ? `Editar Cenário: ${cenarioToEdit.idCenario}` : "Cadastrar Novo Cenário"}
            </h2>
            
            <div className="grid grid-cols-2 gap-4">
                <div className="col-span-1 space-y-4">
                    {/* ID CENÁRIO */}
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">ID do Cenário (Ex: QR-001)</label>
                        <input
                            type="text"
                            value={idCenario}
                            onChange={(e) => setIdCenario(e.target.value.toUpperCase())}
                            className="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500"
                            placeholder="CRD-005"
                            disabled={loading || isEditing}
                        />
                        {isEditing && <p className="text-xs text-red-500 mt-1">O ID do Cenário não pode ser alterado após a criação.</p>}
                    </div>

                    {/* TÍTULO */}
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Título do Cenário</label>
                        <input
                            type="text"
                            value={titulo}
                            onChange={(e) => setTitulo(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500"
                            placeholder="Pix com QR Code Estático"
                            disabled={loading}
                        />
                    </div>

                    {/* PACOTE */}
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Pacote (Grupo de Testes)</label>
                        <input
                            type="text"
                            value={pacote}
                            onChange={(e) => setPacote(e.target.value)}
                            className="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500"
                            placeholder="QR Code"
                            disabled={loading}
                        />
                    </div>

                    {/* PRÉ-CONDIÇÃO */}
                    <div>
                        <label className="block text-gray-700 font-semibold mb-1">Pré-Condição</label>
                        <textarea
                            value={preCondicao}
                            onChange={(e) => setPreCondicao(e.target.value)}
                            rows="2"
                            className="w-full p-2 border border-gray-300 rounded-lg resize-none"
                            placeholder="Ex: Usuário logado; Cartão habilitado."
                            disabled={loading}
                        />
                    </div>
                </div>

                <div className="col-span-1 space-y-4">
                    <label className="block text-gray-700 font-semibold mb-1">Passos de Execução (Ação do QA)</label>
                    
                    {/* ADICIONAR PASSO */}
                    <div className="flex space-x-2">
                        <input
                            type="text"
                            value={passoInput}
                            onChange={(e) => setPassoInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddPasso()}
                            className="flex-1 p-2 border border-gray-300 rounded-lg"
                            placeholder="Descreva o passo e Resultado Esperado..."
                            disabled={loading}
                        />
                        <button 
                            onClick={handleAddPasso}
                            type="button" 
                            className="bg-blue-500 text-white p-2 rounded-lg hover:bg-blue-600 transition-colors text-sm font-semibold disabled:opacity-50"
                            disabled={loading}
                        >
                            Adicionar
                        </button>
                    </div>

                    {/* LISTA DE PASSOS */}
                    <div className="max-h-64 overflow-y-auto border border-gray-200 p-2 rounded-lg bg-gray-50">
                        {passos.length > 0 ? (
                            <ol className="list-decimal list-inside space-y-2">
                                {passos.filter(p => p.trim() !== '').map((passo, index) => (
                                    <li key={index} className="flex justify-between items-center bg-white p-2 rounded-md shadow-sm text-sm text-gray-700">
                                        <span>{passo}</span>
                                        <button 
                                            onClick={() => handleRemovePasso(index)} 
                                            type="button" 
                                            className="text-red-500 hover:text-red-700 ml-2 text-lg font-bold disabled:opacity-50"
                                            disabled={loading}
                                        >
                                            &times;
                                        </button>
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p className="text-gray-500 italic text-sm">Nenhum passo adicionado. Adicione o primeiro passo acima.</p>
                        )}
                    </div>
                </div>
            </div>

            {message && <p className={`text-sm mt-4 text-center p-2 rounded-md ${message.includes('sucesso') ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{message}</p>}

            <div className="flex justify-end space-x-3 border-t pt-4 mt-4">
                <button 
                    onClick={onCancel} 
                    className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors"
                    disabled={loading}
                >
                    Cancelar
                </button>
                <button 
                    onClick={handleSubmit} 
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50"
                    disabled={loading}
                >
                    {loading ? 'Salvando...' : (isEditing ? 'Salvar Alterações' : 'Criar Cenário')}
                </button>
            </div>
        </div>
    );
};

/**
 * Novo Componente: Gerenciador do Catálogo de Cenários
 */
const CenarioManager = ({ onReturn, cenarios, onDelete, onCreate, onUpdate, loading, error, fetchCenarios }) => {
    const [cenarioToEdit, setCenarioToEdit] = useState(null);
    const [showForm, setShowForm] = useState(false);
    
    // Agrupa os cenários por pacote (para visualização limpa)
    const cenariosAgrupados = cenarios.reduce((acc, cenario) => {
        if (!acc[cenario.pacote]) {
            acc[cenario.pacote] = [];
        }
        acc[cenario.pacote].push(cenario);
        return acc;
    }, {});

    const handleSave = async (id, data) => {
        try {
            if (id) {
                await onUpdate(id, data);
            } else {
                await onCreate(data);
            }
            // Sucesso
            setCenarioToEdit(null);
            setShowForm(false);
            fetchCenarios(); // Recarrega a lista após a operação
        } catch (error) {
            // Se o erro foi pego aqui, é porque o onSave/onCreate/onUpdate lançou uma exceção,
            // que será exibida no formulário CenarioForm. O formulário deve lidar com isso.
            console.error("Falha na operação de salvar:", error);
            // Reabre o formulário se houve falha, para mostrar a mensagem de erro.
            setShowForm(true); 
            throw error; // Relança para o formulário exibir a mensagem
        }
    };

    const handleDelete = async (id) => {
        // NOTE: Usando window.confirm provisoriamente, idealmente seria um modal customizado.
        if (window.confirm("Tem certeza que deseja EXCLUIR este cenário? Esta ação é irreversível.")) {
            try {
                await onDelete(id);
                fetchCenarios(); // Recarrega a lista após exclusão
            } catch (error) {
                 alert("Erro ao excluir cenário: " + (error.message || "Erro de API."));
            }
        }
    };
    
    // Função para abrir o formulário em modo edição
    const handleEdit = (cenario) => {
        setCenarioToEdit(cenario);
        setShowForm(true);
    };

    if (error) {
         return (
            <div className="bg-white p-6 rounded-lg shadow-2xl w-full max-w-4xl mx-auto mt-4">
                <p className="text-red-600 font-bold">Erro ao carregar catálogo:</p>
                <p className="text-gray-700">{error}</p>
                 <button 
                    onClick={onReturn}
                    className="mt-4 text-blue-600 hover:text-blue-800 font-semibold"
                >
                    &larr; Voltar para Demandas
                </button>
            </div>
        );
    }
    
    if (loading) {
        return <p className="text-center p-8 text-xl text-blue-600">Carregando Catálogo de Cenários...</p>;
    }


    return (
        <div className="bg-white p-6 rounded-lg shadow-2xl min-h-[80vh] w-full max-w-4xl mx-auto">
            <div className="flex justify-between items-center border-b pb-3 mb-6">
                <h2 className="text-3xl font-extrabold text-gray-800">
                    Catálogo de Cenários Dinâmicos
                </h2>
                <div className="flex space-x-3">
                    <button
                        onClick={() => {setShowForm(true); setCenarioToEdit(null);}}
                        className="bg-green-600 text-white font-semibold py-2 px-4 rounded-lg shadow-md hover:bg-green-700 transition-colors flex items-center space-x-2"
                    >
                        + Novo Cenário
                    </button>
                    <button 
                        onClick={onReturn}
                        className="bg-gray-300 text-gray-700 font-semibold py-2 px-4 rounded-lg shadow-md hover:bg-gray-400 transition-colors"
                    >
                        Voltar
                    </button>
                </div>
            </div>

            {showForm ? (
                <CenarioForm 
                    onSave={handleSave} 
                    onCancel={() => {setShowForm(false); setCenarioToEdit(null);}}
                    cenarioToEdit={cenarioToEdit}
                />
            ) : (
                <div className="space-y-6">
                    {Object.keys(cenariosAgrupados).length === 0 ? (
                        <p className="text-center p-8 text-gray-500 italic">
                            Nenhum cenário cadastrado no catálogo.
                        </p>
                    ) : (
                        Object.entries(cenariosAgrupados).map(([pacoteNome, cenariosLista]) => (
                            <div key={pacoteNome} className="border p-4 rounded-lg shadow-inner">
                                <h3 className="text-xl font-bold text-gray-700 mb-3 border-b pb-1">
                                    Pacote: {pacoteNome} ({cenariosLista.length} Cenários)
                                </h3>
                                <div className="space-y-2">
                                    {cenariosLista.map(cenario => (
                                        <div key={cenario.id} className="flex justify-between items-center bg-white p-3 rounded-md shadow-sm border-l-4 border-blue-500">
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-gray-800">{cenario.idCenario} - {cenario.titulo}</span>
                                                <span className="text-sm text-gray-500 italic">{cenario.preCondicao}</span>
                                            </div>
                                            <div className="space-x-2">
                                                <button 
                                                    onClick={() => handleEdit(cenario)}
                                                    className="text-indigo-600 hover:text-indigo-800 text-sm font-semibold"
                                                >
                                                    Editar
                                                </button>
                                                <button 
                                                    onClick={() => handleDelete(cenario.id)}
                                                    className="text-red-600 hover:text-red-800 text-sm font-semibold"
                                                >
                                                    Excluir
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

const ListaDemandas = ({ demandas, execucoes, pacotesDisponiveis, onViewExecution, onCreateDemand }) => {
    const [showCreateModal, setShowCreateModal] = useState(false);
    
    return (
        <div className="bg-white p-6 rounded-lg shadow-2xl min-h-[80vh] w-full max-w-4xl mx-auto">
            <div className="flex justify-between items-center border-b pb-3 mb-6">
                <h2 className="text-3xl font-extrabold text-gray-800">
                    Gerenciamento de Demandas
                </h2>
                <button
                    onClick={() => setShowCreateModal(true)}
                    className="bg-green-600 text-white font-semibold py-2 px-4 rounded-lg shadow-md hover:bg-green-700 transition-colors flex items-center space-x-2"
                >
                    + Nova Demanda
                </button>
            </div>
            
            <div className="space-y-6">
                {demandas.length === 0 ? (
                    <p className="text-center p-8 text-gray-500 italic">
                        Nenhuma demanda registrada. Clique em "Nova Demanda" para começar.
                    </p>
                ) : (
                    demandas.map(demanda => (
                        <DemandCard
                            key={demanda.id}
                            demanda={demanda}
                            execucoes={execucoes}
                            onViewExecution={onViewExecution}
                        />
                    ))
                )}
            </div>
            
            {showCreateModal && (
                <CreateDemandModal 
                    onSave={onCreateDemand} 
                    onClose={() => setShowCreateModal(false)}
                    pacotesDisponiveis={pacotesDisponiveis} 
                />
            )}
        </div>
    );
};


/**
 * Componente Principal da Aplicação (App)
 */
const App = () => {
  // Estado dos dados e navegação
  const [demandas, setDemandas] = useState([]);
  const [execucoes, setExecucoes] = useState([]); 
  const [pacotesDisponiveis, setPacotesDisponiveis] = useState([]);
  const [cenariosCatalogo, setCenariosCatalogo] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [currentView, setCurrentView] = useState('demandas'); // 'demandas' | 'execucao' | 'cenarios'
  const [selectedDemanda, setSelectedDemanda] = useState(null);
  
  // --- FUNÇÕES DE BUSCA DE DADOS ---

  // 1. Carrega o catálogo de cenários via nova API /api/cenarios (Para o CenarioManager)
  const fetchCenarios = useCallback(async () => {
    try {
        const data = await fetchWithRetry(`${API_BASE_URL}/cenarios`, { method: 'GET' });
        setCenariosCatalogo(data);
    } catch (err) {
        setError('Falha ao carregar o Catálogo de Cenários. Verifique se o CenarioController está ativo.');
        console.error("Erro ao carregar cenários:", err);
    }
  }, []);

  // 2. Carrega todos os nomes de pacotes únicos (Para o Modal de Criação de Demanda)
  const fetchPacotes = useCallback(async () => {
    try {
        const data = await fetchWithRetry(`${API_BASE_URL}/pacotes/nomes`, { method: 'GET' });
        setPacotesDisponiveis(data);
    } catch (err) {
        setError('Falha ao carregar pacotes base.');
        console.error("Erro ao carregar pacotes:", err);
    }
  }, []);

  // 3. Carrega a lista de Demandas (chamada na inicialização e ao retornar da execução)
  const fetchDadosIniciais = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
        const demandasData = await fetchWithRetry(`${API_BASE_URL}/demandas`, { method: 'GET' });
        // O Back-end agora inclui totalCenarios no DemandaResponse
        setDemandas(demandasData);
        setExecucoes([]); 
    } catch (err) {
        const errorMessage = err.message || 'Erro de comunicação. Verifique a API.';
        setError('Falha ao carregar demandas: ' + errorMessage);
        console.error("Erro ao carregar demandas:", err);
    } finally {
        setLoading(false);
    }
  }, []);

  // 4. Carrega o Plano de Execução (para a tela de execução)
  const fetchExecucoesDaDemanda = useCallback(async (demandaId) => {
      try {
          const execData = await fetchWithRetry(`${API_BASE_URL}/execucoes/demanda/${demandaId}`, { method: 'GET' });
          setExecucoes(execData);
      } catch (err) {
          setError(`Falha ao carregar plano de execução para ID ${demandaId}.`);
          console.error("Erro ao carregar execuções:", err.response || err);
          setExecucoes([]);
      }
  }, []);


  // Efeito para carregar dados na montagem
  useEffect(() => {
    fetchPacotes();
    fetchDadosIniciais();
  }, [fetchPacotes, fetchDadosIniciais]);

  // --- FUNÇÕES DE TRANSAÇÃO (CENÁRIOS) ---
  
  const handleCreateCenario = async (data) => {
    await fetchWithRetry(`${API_BASE_URL}/cenarios`, { 
        method: 'POST', 
        body: JSON.stringify(data),
    });
    fetchPacotes(); // Recarrega os nomes de pacotes caso um novo tenha sido criado
  };

  const handleUpdateCenario = async (id, data) => {
    await fetchWithRetry(`${API_BASE_URL}/cenarios/atualizar/${id}`, { 
        method: 'PUT', 
        body: JSON.stringify(data),
    });
  };

  const handleDeleteCenario = async (id) => {
    await fetchWithRetry(`${API_BASE_URL}/cenarios/${id}`, { 
        method: 'DELETE',
    });
    fetchCenarios(); // Recarrega a lista após exclusão
    fetchPacotes(); // Recarrega os pacotes
  };
  
  // --- FUNÇÕES DE TRANSAÇÃO (DEMANDAS E EXECUÇÕES) ---

  const handleCreateDemand = async (requestData) => {
    const data = await fetchWithRetry(`${API_BASE_URL}/demandas`, { 
        method: 'POST', 
        body: JSON.stringify(requestData),
    });
    await fetchDadosIniciais();
    return data;
  };

  const handleUpdateStatus = async (execucaoId, newStatus, observacao) => {
    const requestData = {
        status: newStatus, 
        observacao: observacao,
    };

    const updatedExec = await fetchWithRetry(`${API_BASE_URL}/execucoes/${execucaoId}`, { 
        method: 'PUT', 
        body: JSON.stringify(requestData),
    });
    
    return updatedExec;
  };
  
  // --- GESTÃO DE TELAS E ESTADO ---
  
  const handleViewExecution = async (demanda) => {
    setSelectedDemanda(demanda);
    setCurrentView('execucao');
    await fetchExecucoesDaDemanda(demanda.id);
  };
  
  const handleReturnToDemands = () => {
    setCurrentView('demandas');
    setSelectedDemanda(null);
    setExecucoes([]);
    fetchDadosIniciais(); 
  };
  
  const handleNavigateToCenarios = () => {
    setCurrentView('cenarios');
    fetchCenarios(); // Carrega o catálogo ao entrar na tela
  };

  const updateExecutionsAfterUpdate = async (demandaId) => {
    await fetchExecucoesDaDemanda(demandaId);
  };
  

  if (loading && !error) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100">
            <p className="text-xl text-blue-600 animate-pulse">Carregando dados do back-end...</p>
        </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      <header className="bg-white shadow-md p-4 mb-8">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
            <h1 className="text-2xl font-bold text-blue-800 cursor-pointer" onClick={handleReturnToDemands}>
                Gerenciador de Testes POS (QA)
            </h1>
            <nav className="space-x-4">
                <button 
                    onClick={handleReturnToDemands} 
                    className="text-gray-600 hover:text-blue-600 font-semibold"
                >
                    Demandas
                </button>
                <button 
                    onClick={handleNavigateToCenarios} 
                    className="text-gray-600 hover:text-blue-600 font-semibold"
                >
                    Catálogo de Cenários
                </button>
            </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 py-4">
        {error && (
            <div className="p-4 mb-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">
                <p className="font-bold">Erro de Conexão:</p>
                <p>{error}</p>
                <p className="text-sm mt-1">Verifique se o seu Back-end Spring Boot está rodando em http://localhost:8080.</p>
            </div>
        )}
        
        {currentView === 'demandas' && (
          <ListaDemandas 
            demandas={demandas} 
            execucoes={execucoes}
            pacotesDisponiveis={pacotesDisponiveis}
            onCreateDemand={handleCreateDemand}
            onViewExecution={handleViewExecution}
          />
        )}

        {currentView === 'execucao' && selectedDemanda && (
          <PlanoExecucao 
            demanda={selectedDemanda}
            execucoes={execucoes} 
            onUpdateStatus={handleUpdateStatus}
            onReturn={handleReturnToDemands}
            onExecutionsUpdated={updateExecutionsAfterUpdate} 
          />
        )}
        
        {currentView === 'cenarios' && (
            <CenarioManager
                onReturn={handleReturnToDemands}
                cenarios={cenariosCatalogo}
                onDelete={handleDeleteCenario}
                onCreate={handleCreateCenario}
                onUpdate={handleUpdateCenario}
                loading={loading}
                error={error}
                fetchCenarios={fetchCenarios}
            />
        )}
      </main>

      <footer className="text-center p-4 text-sm text-gray-500">
        Desenvolvido com React e Spring Boot. API Base: {API_BASE_URL}
      </footer>
    </div>
  );
};

export default App;