import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Arquivo: vite.config.js
export default defineConfig({
  plugins: [react()],
  // Removendo a configuração explícita do PostCSS aqui, pois ela deve estar no postcss.config.js
  // Se a estilização falhar, o problema é puramente no PostCSS
  css: {
    // A configuração PostCSS deve ser lida automaticamente pelo Vite
  },
  server: {
    // Configuração para comunicação com o Spring Boot
    host: true,
    port: 5173
  }
})