# Caixa da Cantina — PDV Offline-First & White-Label

Aplicação web progressiva (**PWA**) **local-first** e **offline-first**, projetada para operar o frente de caixa (PDV) de cantinas em festas paroquiais, quermesses e eventos comunitários diretamente no smartphone em modo retrato.

## Principais Funcionalidades

- **Operação Mobile Focada no Caixa (Zona do Polegar):** o PDV ocupa a tela inteira com filtros de categoria e barra de total/cobrança ancorados diretamente na base da tela, grade responsiva de produtos com `+1` ao toque (feedback tátil), `-` para ajustes e confirmação em 2 toques para limpar o carrinho. Telas secundárias (**Vendas**, **Fechamento** e **Gestão**) ficam recolhidas em um menu discreto no topo (`⋮`), com botão direto de retorno ao **Caixa**.
- **White-Label em Tempo Real:** personalização de nome da instituição, nome do evento, categorias, logo (redimensionada automaticamente para `256×256px` em WebP) e paleta dinâmica **Material Design 3** (Claro & Escuro) com **preview ao vivo** de cor e logo antes de salvar.
- **Meios de Pagamento Configuráveis:** na aba **Gestão → Geral**, é possível habilitar ou desabilitar individualmente **Dinheiro**, **Pix**, **Débito**, **Crédito** e **Fiado** (mantendo ao menos 1 meio ativo). Meios desabilitados ficam ocultos na tela de finalização da venda e são sincronizados ao compartilhar o evento.
- **Checkout com Cálculo de Troco e Fiado:** atalhos rápidos de notas (`Exato`, `R$ 10,00`, `R$ 20,00`, `R$ 50,00`, `R$ 100,00`), cálculo instantâneo de troco ou valor faltante, registro obrigatório do nome do devedor na opção **Fiado** e validação inteira em centavos.
- **Zero Backend & Fallback em RAM:** persistência local no **IndexedDB** (`idb`) com fallback automático para memória RAM caso o navegador restrinja a cota de armazenamento.
- **Compartilhamento entre Voluntários:** sincronização de identidade, tema, meios de pagamento habilitados e catálogo via link comprimido na URL (`#import=...` com `lz-string`) ou arquivo `.json` (incluindo a logo e compatível com File Handling API / `launchQueue`).
- **Histórico de Vendas & Estorno:** tela **Vendas** no menu (`⋮`) exibindo todos os pedidos realizados em ordem cronológica com filtro por meio de pagamento e opção **Estornar / Remover** (com confirmação e proteção por PIN, quando configurado) para corrigir lançamentos errados ou devoluções de produtos/fichas.
- **Fechamento de Caixa & WhatsApp:** resumo de faturamento, quebra por meio de pagamento, ranking de itens vendidos, relação **Fiado — A Receber** por pessoa com botão **Receber** para abater parcialmente ou quitar a dívida (`Dinheiro`, `Pix`, `Débito` ou `Crédito`) antes de fechar o caixa, compartilhamento formatado para WhatsApp e limpeza de vendas protegida por PIN de 4 dígitos.
- **PWA Offline & Atualização Segura:** Service Worker configurado com `registerType: 'prompt'` para evitar recarregamentos durante o atendimento.

## Stack Tecnológica

- **Gerenciador de Pacotes:** `pnpm`
- **Bundler & Linguagem:** Vite + TypeScript Vanilla (`strict: true`)
- **Estilização:** Tailwind CSS v4 (`@tailwindcss/vite`, sem `tailwind.config.js` ou `postcss.config.js`)
- **Design System:** `@material/web` + `@material/material-color-utilities` + Material Symbols Outlined
- **Persistência & PWA:** `idb`, `lz-string`, `vite-plugin-pwa`
- **Testes:** `vitest`, `@vitest/coverage-v8`, `fake-indexeddb`, `jsdom`

## Arquitetura

O projeto segue separação em camadas inspirada em **Arquitetura Hexagonal (Ports & Adapters)**:

```text
src/
├── domain/          # Regras puras em centavos, carrinho, relatórios, validadores e portas
├── infrastructure/  # IndexedDB + fallback RAM, tema M3, compartilhamento URL/JSON e PWA
├── ui/              # Views desacopladas (Onboarding, PDV, Pagamento, Fechamento, Gestão) e UIController
├── main.ts          # Bootstrap da aplicação
└── style.css        # Tailwind CSS v4 + mapeamento de tokens M3
```

Para detalhes completos dos contratos e requisitos, consulte [SPEC.md](file:///Users/douglas/Projects/caixa-da-festa/SPEC.md).

## Como Executar

```bash
# Instalar dependências
pnpm install

# Rodar em desenvolvimento
pnpm dev

# Verificar tipagem TypeScript
pnpm typecheck

# Executar testes unitários
pnpm test

# Executar testes com cobertura (metas: >= 90% domain, >= 80% infrastructure)
pnpm test:coverage

# Gerar build de produção e PWA
pnpm build

# Visualizar build localmente
pnpm preview
```

## Integração Contínua (CI)

O workflow [.github/workflows/ci.yml](file:///Users/douglas/Projects/caixa-da-festa/.github/workflows/ci.yml) executa `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test:coverage` e `pnpm build` em cada push na branch `main` e em pull requests.
