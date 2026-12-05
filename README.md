# Hackathon — Salvador mais inteligente e resiliente

Projeto para o hackathon cujo desafio é: **como podemos tornar Salvador mais inteligente e resiliente?**

## Tema

- **Eixo principal:** Cidade Inclusiva (acessibilidade, segurança e qualidade de vida)
- **Eixo de apoio:** Dados e Cidade Inteligente
- **Recorte:** segurança de mulheres com medida protetiva de urgência em Salvador

## A solução

**Guarda** é uma plataforma de proteção preventiva para medidas protetivas, em celular comum, com três telas sincronizadas em tempo real:

- **Mulher protegida:** aviso calmo de possível aproximação, botão de ajuda (segurar 3 s), relatos e rede de apoio.
- **Pessoa submetida à medida:** aviso fixo para se afastar. Nunca recebe mapa, distância, direção nem horário.
- **Painel da equipe de acompanhamento:** casos, linha do tempo, visitas do dia por guarnição e comunicação ao Judiciário. O sistema sugere a ordem; a equipe decide.

Há também o celular da guarnição, que registra a visita em 5 perguntas.

> **Demonstração com dados 100% fictícios.** Não monitora, não protege e não aciona serviços reais.

## Status

MVP navegável com dados fictícios: quatro cenários simulados (encontro no shopping, recorrência, emergência e sem internet), 48 casos de exemplo em bairros de Salvador e mapa local da cidade.

## Regras de desenho

- Cada perfil tem sua própria porta na API (`/api/protegida/`, `/api/submetida/`, `/api/painel/`, `/api/guarnicao/`). Nada da protegida chega à submetida.
- As posições ficam só no servidor (`apps/proximidade`). O painel vê uma área aproximada de 150 m, não o trajeto de ninguém.
- O alerta dispara após 20 s dentro do raio e só encerra 50 m além dele. Com GPS impreciso, sai marcado como baixa confiança.
- Uma violação só é confirmada por ação humana no painel.
- Painel e guarnição usam 2FA e sessão de 15 min. Campos sensíveis são cifrados e há trilha de auditoria.

## Estrutura

```
backend/    Django + Channels (apps: contas, casos, proximidade, tempo_real, seguranca, demo)
frontend/   React + Vite + TypeScript (áreas: protegida, submetida, painel, guarnicao)
scripts/    demo-offline.sh: sobe tudo no notebook, sem internet
```

## Como rodar

1. `cp .env.example .env` e preencha as variáveis (as instruções estão no próprio arquivo).
2. Desenvolvimento: `docker compose up`.
3. Demonstração no notebook, com os celulares na mesma rede: `sh scripts/demo-offline.sh`. O script mostra o endereço para abrir nos celulares e no painel.

No painel, `Ctrl+Shift+D` abre a gaveta do roteiro: iniciar cenários, simular falhas e reiniciar tudo.

## Testes

- Backend: `cd backend && pytest`
- Frontend: `cd frontend && npm test && npm run build`
- Ponta a ponta (com o sistema de pé): `cd frontend && npx playwright test`

## Mapa

Tiles do OpenStreetMap (licença ODbL) via Protomaps, servidos pelo próprio sistema. Atualizar: `cd frontend && npm run mapa`.
