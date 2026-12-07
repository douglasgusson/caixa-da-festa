# SPEC — Caixa da Cantina (PDV Offline-First & White-Label)

## 1. Visão Geral e Objetivo
Aplicação web progressiva (PWA) **local-first** e **offline-first**, construída para operar o frente de caixa (PDV) de cantinas em festas paroquiais, quermesses e eventos comunitários.
- **Foco de Interface:** Smartphones em modo retrato (`portrait`), ergonomia pensada para operação rápida com uma mão (controles críticos na zona do polegar, na base da tela).
- **White-Label:** 100% personalizável pelo usuário (nome da igreja/instituição, nome do evento, logo e paleta de cores dinâmica Material Design 3 Light & Dark), sem alterar código-fonte.
- **Zero Backend:** Toda persistência ocorre localmente no IndexedDB com fallback gracioso para memória RAM caso o navegador restrinja cota de armazenamento. O compartilhamento de catálogo e identidade entre aparelhos de voluntários ocorre via link comprimido na URL (`#import=...`) ou arquivo `.json`.

---

## 2. Stack Tecnológica e Restrições Obrigatórias
- **Gerenciador de Pacotes:** `pnpm` (usar sempre `pnpm` para scripts e dependências; nunca gerar `package-lock.json` ou `yarn.lock`; manter `pnpm-lock.yaml` atualizado para o CI).
- **Bundler, Framework & Roteamento:** Vite + **React 19** + **React Router** (`react-router`, Data Mode) + TypeScript (`strict: true`).
- **Estilização:** Tailwind CSS v4 via `@tailwindcss/vite`.
  - Usar `@import "tailwindcss";` e `@theme { ... }` diretamente no `src/style.css`.
  - **Não criar `tailwind.config.js` ou `postcss.config.js`**.
- **Design System (Material Design 3 — Light & Dark):**
  - Primitivos React próprios em `src/ui/primitives/` estilizados com os tokens dinâmicos `--md-sys-color-*` e `<dialog>` nativo.
  - Paleta dinâmica gerada em runtime via `@material/material-color-utilities` (`themeFromSourceColor`, `argbFromHex`, `hexFromArgb`), aplicando tokens `--md-sys-color-*` tanto para modo Claro quanto Escuro.
  - Ícones via Material Symbols Outlined (com cache offline no Workbox).
- **Persistência, Serialização & Testes:**
  - `idb` para IndexedDB + `lz-string` para compartilhamento comprimido via URL + `qrcode`/`jsqr` para QR Code offline.
  - `vite-plugin-pwa` com `registerType: 'prompt'` (atualização segura controlada pelo usuário via Snackbar/banner, evitando recarregar a página no meio de uma venda).
  - `vitest` + `@vitest/coverage-v8` + `fake-indexeddb` + `jsdom` + `@testing-library/react` para testes unitários, de fluxo de UI e cobertura.

---

## 3. Arquitetura e Estrutura de Pastas

Adotar separação estrita em camadas (`domain`, `infrastructure`, `ui`), inspirada em Arquitetura Hexagonal / Ports & Adapters:
- **`domain/`**: Lógica de negócio pura, 100% agnóstica de DOM, IndexedDB ou bibliotecas de UI (testável de forma determinística).
- **`infrastructure/`**: Implementações concretas das portas (IndexedDB com fallback em RAM, tema M3, compartilhamento URL/JSON, ciclo de vida PWA e File Handling API).
- **`ui/`**: Componentes visuais desacoplados e `UIController` gerenciando estado de tela e eventos do usuário.

```text
├── .github/
│   └── workflows/
│       └── ci.yml                    # Pipeline GitHub Actions (typecheck, test:coverage, build)
├── index.html                        # Viewport mobile, meta theme-color, fontes e shell inicial
├── vite.config.ts                    # Configuração @tailwindcss/vite + VitePWA + Vitest Coverage
├── vercel.json                       # Rewrite SPA fallback (/ -> /index.html) para Vercel
├── package.json                      # Scripts dev, typecheck, test, test:coverage, build, preview
├── pnpm-lock.yaml                    # Lockfile obrigatório para --frozen-lockfile no CI
├── SPEC.md                           # Esta especificação
├── src/
│   ├── domain/
│   │   ├── types.ts                  # Modelos centrais (AppConfig, Product, CartItem, Sale, etc.)
│   │   ├── ports.ts                  # Interfaces/Portas (IStorageRepository, IShareCodec, etc.)
│   │   ├── cart.ts                   # Regras puras do carrinho (adição, remoção, totais, troco)
│   │   ├── cash-session.ts           # Abertura/fechamento de caixa, saldo inicial e conferência
│   │   ├── consolidation.ts          # Consolidação multi-dispositivos, deduplicação e WhatsApp geral
│   │   ├── report-aggregator.ts      # Consolidação de vendas por pagamento, ranking e texto WhatsApp
│   │   ├── currency.ts               # Formatação BRL (centavos <-> string) e cálculos inteiros seguros
│   │   ├── validators.ts             # Validação de PIN, produtos, configurações e payloads JSON
│   │   └── sample-event.ts           # Gerador embutido de evento de exemplo (Paróquia São José)
│   ├── infrastructure/
│   │   ├── pwa/
│   │   │   ├── pwa-manager.ts        # Instalação PWA (beforeinstallprompt) e File Handling (launchQueue)
│   │   │   └── register-pwa.ts       # Registro do Service Worker e aviso de nova versão disponível
│   │   ├── storage/
│   │   │   └── indexeddb-repository.ts # Implementação IStorageRepository (IndexedDB + fallback RAM)
│   │   ├── theme/
│   │   │   └── m3-theme-manager.ts   # Paleta M3 dinâmica (Light/Dark), meta theme-color e resize de logo
│   │   ├── qr/
│   │   │   └── qr-service.ts         # Geração de QR Code SVG e leitura por câmera (jsQR/BarcodeDetector)
│   │   └── share/
│   │       ├── share-service.ts      # Serialização URL (#import=...) com lz-string e import/export .json
│   │       └── closure-share-service.ts # Links #closure=... e .json para consolidação de fechamentos
│   ├── ui/
│   │   ├── primitives/               # Primitivos M3 em React (Button, Dialog, TextField, Switch, etc.)
│   │   ├── layout/                   # Shell global (AppShell, AppHeader, AppBanners, ToastHost, Imports)
│   │   ├── router/
│   │   │   └── routes.tsx            # Árvore de rotas Data Mode, guards e lazy routes
│   │   ├── features/
│   │   │   ├── onboarding/           # OnboardingWizard.tsx (Criar, Importar por QR/link/.json ou Exemplo)
│   │   │   ├── pos/                  # PosView.tsx + PaymentDialog.tsx (frente de caixa mobile)
│   │   │   ├── sales/                # SalesView.tsx (histórico, filtros e estorno com PIN)
│   │   │   ├── closing/              # ReportView.tsx, ActiveSessionView, ClosedSessionEmptyView, modais
│   │   │   ├── consolidation/        # ConsolidateTab.tsx, ShareClosureDialog, ScanQrDialog, ImportClosureDialog
│   │   │   ├── qr/                   # QrScannerDialog.tsx (scanner reutilizável lazy para câmera e imagem)
│   │   │   ├── volunteers/           # VolunteersView.tsx + VolunteerQrPanel.tsx (/voluntarios guiado)
│   │   │   └── admin/                # AdminView.tsx (AdminPinGate + abas), GeneralTab, ProductsTab, EndEventView
│   │   └── store/
│   │       ├── ui-controller.ts      # Orquestrador agnóstico de UI <-> Repositório
│   │       └── controller-context.tsx # Hook React (useSyncExternalStore) para UIController
│   ├── main.tsx                      # Bootstrap React, tema inicial e mount em #app
│   └── style.css                     # @import "tailwindcss"; + mapeamento @theme dos tokens M3
└── tests/
    ├── currency.test.ts              # Testes de formatação e parsing BRL em centavos
    ├── cart.test.ts                  # Testes de adição/remoção, subtotais e cálculo de troco
    ├── cash-session.test.ts          # Testes de abertura, conferência em dinheiro e fechamentos
    ├── consolidation.test.ts         # Testes de validação, deduplicação e consolidação multi-caixa
    ├── report-aggregator.test.ts     # Testes de consolidação por método e formatação WhatsApp
    ├── validators.test.ts            # Testes de validação de JSON de configuração, produtos e PIN
    ├── sample-event.test.ts          # Testes de integridade dos dados do evento de exemplo
    ├── share-service.test.ts         # Testes de compressão/descompressão URL e compatibilidade JSON
    ├── closure-share-service.test.ts # Testes de links #closure=..., convite WhatsApp e exportação .json
    ├── indexeddb-repository.test.ts  # Testes de persistência, reset e fallback em memória RAM
    ├── pwa-manager.test.ts           # Testes do ciclo beforeinstallprompt e launchQueue
    └── ui-flows.test.tsx             # Testes end-to-end dos fluxos de UI com @testing-library/react
```

---

## 4. Contratos de Domínio (`src/domain/types.ts` e `ports.ts`)

Todos os valores monetários devem ser representados como **inteiros em centavos** (`priceCents`, `totalCents`, `amountPaidCents`, `changeCents`).

```typescript
export type PaymentMethod = 'cash' | 'pix' | 'debit' | 'credit' | 'fiado';
export type ColorSchemeMode = 'light' | 'dark';

export interface AppConfig {
  id: 'default';
  initialized: boolean;
  organizationName: string; // Ex: "Paróquia São José"
  eventName: string;        // Ex: "Festa do Padroeiro 2026"
  themeColor: string;       // Hex string, ex: "#1e40af"
  colorMode: ColorSchemeMode;
  logoDataUrl?: string;     // Data URL WebP redimensionada (máx 256x256px)
  adminPin?: string;        // PIN numérico de 4 dígitos (opcional)
  categories: string[];     // Ex: ["Salgados", "Bebidas", "Doces", "Fichas"]
  enabledPaymentMethods?: PaymentMethod[]; // Meios habilitados no checkout (padrão: todos)
}

export interface Product {
  id: string;
  name: string;
  priceCents: number;
  category: string;
  emoji?: string;
  soldOut: boolean;
  order: number;
}

export interface CartItem {
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
}

export interface FiadoPaymentRecord {
  id: string;
  timestamp: number;
  paymentMethod: SettledPaymentMethod;
  amountCents: number;
  amountPaidCents?: number;
  changeCents?: number;
  sessionId?: string;
}

export interface Sale {
  id: string;
  timestamp: number;
  items: CartItem[];
  totalCents: number;
  paymentMethod: PaymentMethod;
  amountPaidCents?: number;
  changeCents?: number;
  debtorName?: string;                  // Nome da pessoa que ficou devendo (quando paymentMethod === 'fiado')
  fiadoPayments?: FiadoPaymentRecord[]; // Abatimentos parciais ou quitações no fiado
  sessionId?: string;                   // Sessão/turno de caixa em que a venda foi registrada
}

export type CashSessionStatus = 'open' | 'closed';

export interface CashSessionClosingData {
  closedAt: number;
  expectedCashCents: number;
  countedCashCents: number;
  cashDifferenceCents: number;
  closingNotes?: string;
  priorFiadoReceipts: Record<SettledPaymentMethod, number>;
  summary: SaleSummaryReport;
}

export interface CashRegisterSession {
  id: string;
  status: CashSessionStatus;
  openedAt: number;
  openingCashCents: number;
  label?: string;
  operatorName?: string;
  closing?: CashSessionClosingData;
}

export interface SharePayload {
  version: 1;
  config: Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>;
  products: Product[];
}

export interface ClosureSharePayload {
  version: 1;
  type: 'closure';
  eventName: string;
  organizationName: string;
  session: {
    id: string;
    openedAt: number;
    closedAt: number;
    openingCashCents: number;
    expectedCashCents: number;
    countedCashCents: number;
    cashDifferenceCents: number;
    label?: string;
    operatorName?: string;
    closingNotes?: string;
    priorFiadoReceipts: Record<SettledPaymentMethod, number>;
    summary: {
      totalRevenueCents: number;
      totalOrders: number;
      byPaymentMethod: Record<PaymentMethod, { count: number; totalCents: number }>;
      productRanking: ProductRankingItem[];
      fiadoDebtors: Array<{ debtorName: string; orderCount: number; totalCents: number }>;
    };
  };
}

export interface ConsolidatedClosureEntry {
  id: string;
  importedAt: number;
  source: 'local' | 'imported';
  eventName: string;
  organizationName: string;
  session: CashRegisterSession;
}

export interface SaleSummaryReport {
  totalRevenueCents: number;
  totalOrders: number;
  byPaymentMethod: Record<PaymentMethod, { count: number; totalCents: number; percentage: number }>;
  productRanking: Array<{
    productId: string;
    name: string;
    quantitySold: number;
    totalCents: number;
  }>;
  fiadoDebtors: Array<{
    debtorName: string;
    orderCount: number;
    totalCents: number;
    saleIds: string[];
  }>;
}
```

### Presets de Cores Sugeridos (`THEME_PRESETS`)
- Azul Mariano: `#1e40af`
- Vermelho Festivo: `#b91c1c`
- Verde Esperança: `#15803d`
- Dourado / Amarelo: `#b45309`
- Roxo Litúrgico: `#6d28d9`
- Neutro Grafite: `#334155`

### Porta de Persistência (`src/domain/ports.ts`)
```typescript
export interface IStorageRepository {
  getConfig(): Promise<AppConfig | undefined>;
  saveConfig(config: AppConfig): Promise<void>;
  getProducts(): Promise<Product[]>;
  saveProduct(product: Product): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  replaceAllProducts(products: Product[]): Promise<void>;
  getSales(): Promise<Sale[]>;
  addSale(sale: Sale): Promise<void>;
  updateSales(sales: Sale[]): Promise<void>;
  deleteSale(id: string): Promise<void>;
  clearSales(): Promise<void>;
  getSessions(): Promise<CashRegisterSession[]>;
  saveSession(session: CashRegisterSession): Promise<void>;
  deleteSession(id: string): Promise<void>;
  clearSessions(): Promise<void>;
  getConsolidatedClosures(): Promise<ConsolidatedClosureEntry[]>;
  saveConsolidatedClosure(entry: ConsolidatedClosureEntry): Promise<void>;
  deleteConsolidatedClosure(id: string): Promise<void>;
  clearConsolidatedClosures(): Promise<void>;
  resetAllData(): Promise<void>;
}
```

---

## 5. Especificação Detalhada por Camada

### 5.1. Domínio Puro (`src/domain/`)
- **`currency.ts`**: Conversão segura centavos ↔ string BRL (`formatCentsToBRL(1250)` → `"R$ 12,50"`) e parsing de inputs monetários (`parseBRLInputToCents("12,50")` → `1250`).
- **`cart.ts`**: Funções imutáveis para manipular o carrinho (`addItem`, `decrementItem`, `removeItem`, `clearCart`, `calculateCartTotalCents`, `calculateTotalItems`, `calculateChangeCents`).
- **`report-aggregator.ts`**:
  - `buildSaleSummaryReport(sales: Sale[]): SaleSummaryReport` — consolida faturamento total, contagem/valor/percentual por `PaymentMethod`, ranking ordenado por quantidade vendida e relação consolidada de devedores do `Fiado` (`fiadoDebtors` com `saleIds`).
  - `settleFiadoSales(...)` — aplica recebimento total ou parcial (`amountToSettleCents`) em ordem FIFO sobre vendas fiado selecionadas, convertendo ou registrando `FiadoPaymentRecord` com preservação de troco quando em dinheiro.
  - `formatWhatsAppReport(config: AppConfig, report: SaleSummaryReport, generatedAt?: Date): string` — gera texto limpo e estruturado para prestação de contas via WhatsApp (incluindo a seção **Fiado (A Receber)** quando houver vendas fiado).
- **`validators.ts`**: Valida estrutura de `SharePayload` importado (garantindo integridade antes de sobrescrever o banco), formato de PIN (4 dígitos numéricos), meios de pagamento habilitados (mínimo 1 meio válido) e dados de produto (`name` não vazio, `priceCents > 0`).
- **`sample-event.ts`**: Retorna configuração padrão ("Paróquia São José" / "Festa do Padroeiro") e 8 produtos típicos pré-cadastrados para teste rápido em 1 clique.

### 5.2. Infraestrutura (`src/infrastructure/`)
- **`indexeddb-repository.ts`**:
  - Usa `idb` no banco `'caixa-cantina-db'` (`DB_VERSION = 3`, stores: `config`, `products`, `sales`, `sessions`, `consolidatedClosures`).
  - Envolve operações em `try/catch` com fallback automático para armazenamento em memória (`Map`) caso o dispositivo esteja em modo privado restritivo ou sem cota em disco, notificando o estado degradado sem quebrar o caixa.
- **`m3-theme-manager.ts`**:
  - Gera paleta completa usando `@material/material-color-utilities` (`themeFromSourceColor`), aplicando as variáveis `--md-sys-color-*` conforme `colorMode` (`light` ou `dark`) e atualizando `<meta name="theme-color">`.
  - `processLogoImage(file: File): Promise<string>` — redimensiona para no máximo `256x256px` via `createImageBitmap` + `<canvas>` exportando `image/webp` (`0.82`). Não usar Web Worker.
- **`share-service.ts`**:
  - `buildShareUrl`: serializa `SharePayload` (omitindo `logoDataUrl` para manter o link curto) com `LZString.compressToEncodedURIComponent` em `#import=...`.
  - `parseShareInput`: aceita URL completa contendo `#import=...`, hash isolado ou string comprimida bruta, validando com `validators.ts`.
  - `exportJsonFile`: inclui `logoDataUrl` e baixa `cantina-${slug}.json`.
- **`pwa-manager.ts` & `register-pwa.ts`**:
  - Captura `beforeinstallprompt` para oferecer botão discreto de **"Instalar App"** na tela inicial/configurações.
  - Integra com `window.launchQueue` (File Handling API) para abrir arquivos `.json` de configuração diretamente pelo sistema operacional.
  - Configura `registerSW` com aviso não-intrusivo quando houver atualização do app, evitando reload automático durante atendimento na fila.

### 5.3. Interface React + Roteamento Data Mode + Material Design 3 (`src/ui/`)
- **Roteamento Data Mode & Code Splitting (`src/ui/router/routes.tsx`):**
  - `createBrowserRouter` com rotas aninhadas (`/`, `/onboarding`, `/vendas`, `/fechamento/{atual,historico,consolidar}`, `/voluntarios`, `/gestao/{geral,produtos}`), guards declarativos (`RequireInitialized` / `RequireUninitialized`), `ErrorBoundary`, `HydrateFallback`, metadados de barra superior via `handle` (`useMatches()`) e rewrite SPA em `vercel.json` + `navigateFallback: '/index.html'` no Workbox.
  - Telas secundárias (`/vendas`, `/fechamento/*`, `/voluntarios`, `/gestao/*`) usam propriedade `lazy` em nível de rota, e módulos pesados com QR Code (`VolunteerQrPanel`, `ShareClosureDialog`, `ScanQrDialog`, `QrScannerDialog`) usam `React.lazy` + `Suspense`, mantendo o bundle inicial do **Caixa (PDV)** leve.
- **Zero Layout Shift (CLS), Foco no Caixa & Zona do Polegar:**
  - `AppHeader.tsx` compacto no topo com logo, `eventName`, alternador rápido de tema Claro/Escuro, indicador discreto de status Online/Offline e menu compacto (`more_vert`) para acessar **Caixa**, **Vendas**, **Fechamento**, **Voluntários** e **Gestão**.
  - Nas telas secundárias (**Vendas**, **Fechamento**, **Voluntários** e **Gestão**), o header exibe botão direto de retorno (`arrow_back`) para voltar ao **Caixa** em 1 toque.
- **`features/onboarding/` & `PendingImportDialogs.tsx` (Primeiro Acesso):**
  - Exibido quando `!config?.initialized` e não há importação pendente, organizado por papel de uso:
    1. **Sou voluntário — vou ajudar na festa** (fluxo sem jargões: apontar câmera para QR Code, colar convite do WhatsApp ou abrir `.json`, com prévia de produtos e botão **Começar a Vender**).
    2. **Sou organizador — criar nova festa** (wizard em 3 etapas com barra de progresso: Identidade/Tema/Logo → Meios de pagamento e PIN opcional → Itens iniciais).
    3. **Quero só testar o aplicativo** (1 toque para abrir a festa de exemplo da Paróquia São José).
  - Links `#import=` recebidos diretamente no aparelho exibem modal acolhedor (`Bem-vindo à equipe!` no primeiro acesso, ou `Atualizar cardápio deste aparelho?` preservando vendas já registradas).
- **`features/pos/` (`PosView.tsx` & `PaymentDialog.tsx`):**
  - Grade responsiva (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5`) com toque direto no card para adicionar `+1` (`navigator.vibrate?.(25)`), badge numérico de quantidade e botão `-` para corrigir erros.
  - Produtos com `soldOut === true` ficam visualmente opacos, com badge **"Esgotado"** e toque bloqueado.
  - Filtro horizontal de categorias + barra resumida do carrinho (`Itens`, `Total`, botão `Cobrar`, confirmação em 2 toques ao limpar carrinho) fixos na base da tela.
  - Modal declarativo de pagamento exibindo exclusivamente os meios habilitados na configuração (`Dinheiro`, `Pix`, `Débito`, `Crédito`, `Fiado`), atalhos inteligentes de notas e cálculo instantâneo de **Troco**, além de campo obrigatório para **nome de quem ficou devendo** quando `Fiado` for selecionado.
- **`features/sales/` (`SalesView.tsx`):**
  - Lista cronológica (mais recentes primeiro) com escopo `Turno atual` / `Todas as vendas`, filtros por forma de pagamento, histórico de abatimentos fiado, selo `Turno fechado` e ação **Estornar / Remover** (protegida por PIN quando configurado) para vendas em aberto.
- **`features/closing/` & `features/consolidation/` (Abertura, Fechamento e Consolidação):**
  - Sub-abas **Caixa Atual**, **Fechamentos (`N`)** e **Consolidar (`M`)**.
  - **Abertura:** definição do saldo inicial em dinheiro (fundo de troco, com atalhos rápidos), identificação opcional do turno e responsável; necessária para registrar novas vendas no PDV.
  - **Caixa Atual:** status em tempo real com saldo inicial, entradas em dinheiro, esperado em caixa, recebimentos de fiado de turnos anteriores, cards de faturamento/pedidos do turno, quebra por método, ranking de produtos, **Fiado — A Receber** e botão **Fechar Caixa** (conferência física com diferença calculada ao vivo e observações).
  - **Fechamentos:** histórico imutável de turnos encerrados (com snapshot congelado de conferência em dinheiro, vendas, formas de pagamento e ranking), rodapé enxuto (`Remover`, `Detalhes` e `Enviar`) e modal unificado **Enviar Fechamento** separado em abas **Para Consolidar** (QR Code offline, link WhatsApp `#closure=...`, `.json`) e **Resumo em Texto** (prévia, WhatsApp e cópia).
  - **Consolidar:** banner dedicado quando há fechamentos locais pendentes de inclusão, além de fluxo guiado para somar fechamentos de múltiplos aparelhos sem duplicação (via scanner de QR Code por câmera/imagem, links `#closure=...` ou importação múltipla de `.json`), apresentando conferência geral de dinheiro, quebra por forma de pagamento, ranking unificado de produtos, fiados consolidados e resumo geral para WhatsApp.
- **`features/volunteers/` (`VolunteersView.tsx` & `VolunteerQrPanel.tsx`):**
  - Fluxo isolado acessível direto pelo menu (**Voluntários**, rota `/voluntarios`), sem exigir desbloqueio do PIN de Gestão.
  - Apresenta escolha guiada em etapas (`Voluntário está aqui comigo` → QR Code offline em 2 passos, ou `Enviar pelo WhatsApp` → convite pronto + cópia) além de painel recolhível `Mais opções (backup e receber cardápio)` com backup `.json` (incluindo logo), **Ler QR Code** e importação manual.
- **`features/admin/` (`AdminView.tsx` & `EndEventView.tsx`):**
  - Bloqueio por `adminPin` (`AdminPinGate`) protegendo todas as sub-rotas de gestão: abas **Geral | Produtos** (`AdminView`) e fluxo isolado **Finalizar Evento e Iniciar Novo** (`/app/gestao/encerrar-evento`).
  - Lista de produtos com switch rápido de **Esgotado** em 1 toque, cadastro/edição/exclusão de itens, edição da identidade/tema/logo (com preview ao vivo antes de salvar e reversão automática ao sair), switches para habilitar/desabilitar meios de pagamento (exigindo ao menos 1 ativo) e assistente em 2 etapas para encerrar o evento (alertas não bloqueantes de caixa aberto e fiado, resumo/backup opcional e transição mantendo o cardápio, zerando apenas produtos ou apagando tudo no aparelho).

---

## 6. Estratégia de Testes e Cobertura (`vitest`)

O projeto deve manter alta cobertura de testes automatizados na camada de **Domínio** e nos adaptadores críticos de **Infraestrutura**, garantindo confiabilidade matemática (valores em centavos) e integridade offline.

### Ferramentas & Ambiente de Teste
- **Runner:** `vitest`
- **Cobertura:** `@vitest/coverage-v8`
- **Simulação de Ambiente:** `fake-indexeddb` (para testar `IndexedDBRepository` sem depender de navegador) e `jsdom` (para testar `pwa-manager` e manipulação de URL/DOM).

### Metas Mínimas de Cobertura (`vite.config.ts`)
- **`src/domain/**`**: **≥ 90%** de cobertura de linhas, branches e funções (código 100% puro e determinístico).
- **`src/infrastructure/**`**: **≥ 80%** de cobertura nos módulos de persistência, serialização e PWA.

### Suíte Obrigatória de Testes (`tests/`)

| Arquivo | Escopo e Cenários Obrigatórios |
| --- | --- |
| `tests/currency.test.ts` | Conversão centavos ↔ string BRL (`R$ 0,00`, `R$ 12,50`, `R$ 1.250,90`), parsing tolerante de entrada com vírgula/ponto e ausência de erros de ponto flutuante. |
| `tests/cart.test.ts` | Adição de novos itens, incremento de quantidade existente, decremento até remoção, limpeza do carrinho, soma total em centavos e cálculo de troco (exato, maior que o total e insuficiente). |
| `tests/report-aggregator.test.ts` | Consolidação de vendas vazias e múltiplas vendas, agrupamento e percentuais por `PaymentMethod` (`cash`, `pix`, `debit`, `credit`, `fiado`), consolidação de devedores no `Fiado`, ordenação do ranking de produtos e formatação do relatório para WhatsApp. |
| `tests/validators.test.ts` | Validação de PIN (4 dígitos numéricos vs inválidos), validação de produto (nome vazio, preço zero/negativo), validação de meios de pagamento habilitados (mínimo 1 ativo) e validação estrutural de `SharePayload` (versão inválida, campos ausentes, payload corrompido). |
| `tests/sample-event.test.ts` | Integridade dos dados gerados pelo evento de exemplo (categorias consistentes, preços válidos, IDs únicos). |
| `tests/share-service.test.ts` | Round-trip de compressão/descompressão (`buildShareUrl` → `parseShareInput`) aceitando URL completa, hash `#import=...` ou string bruta; omissão de `logoDataUrl` na URL e preservação no `.json`. |
| `tests/indexeddb-repository.test.ts` | CRUD completo de `config`, `products` (ordenação por `order`, `replaceAllProducts`) e `sales` (ordenação decrescente por `timestamp`, `clearSales`, `resetAllData`), além do **fallback automático para memória RAM** quando o IndexedDB lança erro de cota/acesso. |
| `tests/pwa-manager.test.ts` | Ciclo de captura de `beforeinstallprompt`, disparo do prompt de instalação, reset após `appinstalled` e consumo de arquivos `.json` via `window.launchQueue` (File Handling API). |

---

## 7. Integração Contínua (GitHub Actions)

Todo push na branch `main` e todo `pull_request` devem executar o workflow `.github/workflows/ci.yml` validando tipagem, cobertura de testes e build de produção com `pnpm`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  validate:
    name: Validate & Test
    runs-on: ubuntu-latest
    timeout-minutes: 10

    steps:
      - name: Checkout repository
        uses: actions/checkout@v6

      - name: Setup pnpm
        uses: pnpm/action-setup@v6
        with:
          version: 10

      - name: Setup Node.js
        uses: actions/setup-node@v6
        with:
          node-version: 24
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Typecheck
        run: pnpm typecheck

      - name: Run tests & coverage
        run: pnpm test:coverage

      - name: Build
        run: pnpm build
```

---

## 8. Scripts (`package.json`) e Critérios de Aceite

### Scripts
```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview"
  }
}
```

### Critérios de Aceite
1. `pnpm typecheck`, `pnpm test:coverage` e `pnpm build` devem executar com saída zero (sem erros de tipo, testes falhando ou cobertura abaixo das metas definidas na Seção 6).
2. O workflow `.github/workflows/ci.yml` e o `pnpm-lock.yaml` devem estar presentes e válidos no repositório.
3. O app deve operar 100% offline após o primeiro carregamento, sem perda de vendas ou catálogo.
4. No primeiro acesso em navegador limpo, o Onboarding deve aparecer e permitir concluir a configuração (ou carregar exemplo/importar) em menos de 1 minuto.
5. Toda a jornada de venda (filtrar categoria, adicionar itens, calcular troco e finalizar) deve funcionar confortavelmente em viewport `360x800px` sem scroll horizontal.
