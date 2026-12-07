# 🧾 Caixa da Quermesse

### O frente de caixa gratuito, sem internet e personalizável feito para quermesses, paróquias e festas comunitárias

> **Sem mensalidade. Sem cadastro. Sem depender de internet ou servidor.**  
> Transforme qualquer celular ou tablet dos voluntários em um ponto de venda ágil em menos de 1 minuto.

---

## Por que escolher o Caixa da Quermesse para o seu evento?

Em festas comunitárias, o caixa não pode travar quando o Wi-Fi cai e os voluntários precisam de uma tela simples que qualquer pessoa aprenda a usar em segundos. O **Caixa da Quermesse** foi desenhado exatamente para essa realidade:

- ⚡ **Pronto em menos de 1 minuto:** crie sua festa do zero, carregue o evento de exemplo para testar na hora ou importe tudo de outro aparelho com um toque.
- 📵 **Funciona 100% offline:** depois de aberto a primeira vez, todo o atendimento continua rodando mesmo sem sinal de celular ou internet — todas as vendas ficam salvas com segurança no aparelho.
- 👍 **Feito para atender rápido com uma mão:** produtos em cards grandes com soma `+1` no toque, botão `-` para correções rápidas, confirmação em 2 toques para evitar limpar o carrinho sem querer e filtros/cobrança posicionados na base da tela.
- 📱 **Do celular ao tablet na horizontal:** interface responsiva em **Material Design 3** com modo **Claro e Escuro** que se adapta tanto ao smartphone na mão quanto ao tablet no balcão.
- 🎨 **A cara da sua igreja ou instituição (White-Label):** personalize nome do evento, nome da instituição, logo e paleta de cores completa com **pré-visualização ao vivo antes mesmo de salvar**.
- 💳 **Meios de pagamento sob medida + Fiado inteligente:** habilite apenas os meios aceitos no evento (**Dinheiro**, **Pix**, **Débito**, **Crédito** e **Fiado**). No dinheiro, o app sugere notas acima do total e calcula o troco na hora.
- 📒 **Controle completo de Fiado (inclusive parcial):** registre quem ficou devendo na hora da venda e, no fechamento, receba o valor **total ou parcial** (abatendo aos poucos em dinheiro, Pix ou cartão) com histórico detalhado.
- ↩️ **Histórico de vendas com estorno:** errou um lançamento ou alguém devolveu uma ficha/produto? Acesse a tela de **Vendas**, filtre por pagamento e estorne o pedido com segurança (com proteção opcional por PIN).
- 📊 **Fechamento pronto para o WhatsApp:** total arrecadado, quebra por forma de pagamento, ranking dos itens mais vendidos e lista de fiados em aberto — pronto para enviar no grupo da organização em 1 toque.
- 🔗 **Compartilhe entre voluntários sem servidor:** configure um aparelho e envie o catálogo, cores e formas de pagamento para toda a equipe via **link comprimido** (`#import=...`) ou arquivo **`.json`** (com a logo incluída).

---

## Veja o App em Ação

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/01-onboarding.png" alt="Tela inicial de onboarding" width="240" />
      <br />
      <b>1. Comece em segundos</b>
      <br />
      <sub>Crie seu evento, importe de outro aparelho ou teste com 1 toque.</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/02-caixa-pdv.png" alt="Frente de caixa PDV no celular" width="240" />
      <br />
      <b>2. Caixa ágil na mão</b>
      <br />
      <sub>Toque para somar, ajuste com <code>-</code> e cobre na zona do polegar.</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/03-finalizar-venda.png" alt="Modal de finalização com troco automático" width="240" />
      <br />
      <b>3. Troco sem conta de cabeça</b>
      <br />
      <sub>Atalhos inteligentes de notas acima do total e troco em destaque.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/04-fechamento.png" alt="Tela de fechamento de caixa" width="250" />
      <br />
      <b>4. Fechamento transparente</b>
      <br />
      <sub>Totais por pagamento, ranking dos mais vendidos, gestão de fiado e resumo para WhatsApp.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/05-gestao-dark.png" alt="Tela de gestão em modo escuro com preview de tema" width="250" />
      <br />
      <b>5. Sua identidade e modo escuro</b>
      <br />
      <sub>Preview ao vivo de cor e logo, esgotado em 1 toque e controle dos meios de pagamento.</sub>
    </td>
  </tr>
</table>

---

## Como funciona na prática (3 passos)

1. **Configure ou importe:** no primeiro acesso, cadastre o nome da paróquia/evento, escolha a cor da festa, suba a logo, ative os meios de pagamento desejados e adicione os produtos — ou abra o link/arquivo `.json` enviado pela coordenação.
2. **Atenda a fila sem fila:** marque itens com 1 toque, filtre por categoria (`Salgados`, `Bebidas`, `Doces`, `Fichas`...), receba em Dinheiro (com cálculo automático de troco), Pix, Cartão ou Fiado. Se algum item acabar durante a festa, marque como **Esgotado** em 1 toque na aba **Gestão**.
3. **Feche o caixa com tranquilidade:** confira o histórico em **Vendas** (estornando eventuais erros), dê baixa total ou parcial nos fiados pendentes em **Fechamento** e envie a prestação de contas completa direto para o **WhatsApp** da equipe.

---

## Pensado para o ritmo real da quermesse

- **Segurança contra toques acidentais:** limpar o carrinho exige **2 toques de confirmação** (`Limpar?`) antes de apagar os itens escolhidos.
- **Proteção opcional por PIN:** defina um PIN de 4 dígitos para proteger alterações de catálogo, estornos e o botão de zerar vendas.
- **Instalável como aplicativo (PWA):** adicione à tela inicial do Android, iOS ou tablet e use em tela cheia, com atualizações controladas para nunca recarregar no meio de uma venda.
- **Resiliência garantida:** se o navegador estiver em modo anônimo restritivo sem permissão de disco, o caixa continua operando normalmente em memória temporária com aviso discreto.

---

<details>
<summary><strong>Para Desenvolvedores</strong> — Stack, comandos e arquitetura técnica</summary>

- **Stack:** Vite + TypeScript + React 19 + React Router 8 + Tailwind CSS v4 (`@tailwindcss/vite`), `@material/material-color-utilities`, `idb` (IndexedDB + fallback RAM), `lz-string`, `vite-plugin-pwa`, Vitest + `@vitest/coverage-v8`.
- **Rotas:** `/` (Landing Page pública) e `/app/*` (aplicativo operacional do caixa).
- **Arquitetura:** separação em camadas `src/domain/`, `src/infrastructure/` e `src/ui/` (detalhes completos dos contratos e requisitos em [SPEC.md](./SPEC.md)).

```bash
# Instalar dependências (obrigatório usar pnpm)
pnpm install

# Rodar em desenvolvimento
pnpm dev

# Verificar tipagem TypeScript
pnpm typecheck

# Executar testes unitários e cobertura
pnpm test:coverage

# Gerar build de produção e PWA
pnpm build

# Visualizar build localmente
pnpm preview
```

</details>
