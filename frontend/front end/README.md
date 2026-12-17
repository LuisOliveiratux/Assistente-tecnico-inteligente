# Frontend

React, TypeScript e Vite. O layout usa sidebar no desktop e navegação compacta inferior em telas menores. As consultas e preferências são separadas por conta no navegador; os documentos podem ser armazenados localmente para uso offline.

No desenvolvimento, execute `npm ci` e `npm run dev`. A API é encaminhada por `/api` ao endereço `VITE_PROXY_API` (padrão `http://127.0.0.1:8000`). Para a execução Docker, o Nginx serve os arquivos estáticos e faz proxy para a API.
