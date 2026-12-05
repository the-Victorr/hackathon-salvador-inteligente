import AxeBuilder from "@axe-core/playwright";
import { type APIRequestContext, type Browser, type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

// Credenciais de teste do .env local (geradas para a demo; nunca reais).
const env = Object.fromEntries(
  readFileSync(new URL("../../.env", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const SENHA = env.GUARDA_SENHA_DEMO;

function totp(base32: string, passo = Math.floor(Date.now() / 30000)) {
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of base32.replace(/=+$/, "")) bits += alfabeto.indexOf(c).toString(2).padStart(5, "0");
  const chave = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(passo));
  const h = createHmac("sha1", chave).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

const SEM_DISTANCIA = /\d+\s?(m|km)\b/;
let ana: Page, carlos: Page, agente: Page, guarnicao: Page;
const TOTP_GUARNICAO = env.GUARDA_TOTP_GUARNICAO || env.GUARDA_TOTP_AGENTE;
const contextos: BrowserContext[] = [];

async function entrar(page: Page, usuario: string, otp = false, segredo = env.GUARDA_TOTP_AGENTE) {
  await page.goto("/entrar");
  await page.getByLabel("Usuário").fill(usuario);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  if (otp) {
    await page.getByLabel("Código do autenticador").fill(totp(segredo));
    await page.getByRole("button", { name: "Confirmar código" }).click();
  }
}

async function demo(req: APIRequestContext, caminho: string, corpo?: unknown) {
  const cookies = await agente.context().cookies();
  const csrf = cookies.find((c) => c.name === "csrftoken")?.value ?? "";
  const r = await req.post(`/api/painel/demo/${caminho}`, { data: corpo ?? {}, headers: { "X-CSRFToken": csrf, "X-Acao-Usuario": "1" } });
  expect(r.ok()).toBeTruthy();
}

async function abrirCaso0012() {
  await agente.goto("/painel/assistidas");
  await agente.getByRole("link", { name: "0012" }).click();
  await expect(agente.getByRole("heading", { name: "0012" })).toBeVisible();
}

test.describe.serial("demo ao vivo", () => {
  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    const c1 = await browser.newContext({ ...devices["iPhone 13"] });
    const c2 = await browser.newContext({ ...devices["Pixel 7"] });
    const c3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const c4 = await browser.newContext({ ...devices["iPhone 13"] });
    contextos.push(c1, c2, c3, c4);
    [ana, carlos, agente, guarnicao] = await Promise.all([c1.newPage(), c2.newPage(), c3.newPage(), c4.newPage()]);
    await entrar(agente, "agente", true);
    await expect(agente.getByText(/Visitas de hoje/)).toBeVisible();
    await entrar(guarnicao, "guarnicao1", true, TOTP_GUARNICAO);
    await expect(guarnicao.getByRole("heading", { name: "Visitas de hoje" })).toBeVisible();
    await entrar(ana, "ana");
    await entrar(carlos, "carlos");
    await expect(ana.getByText("Você é: Ana, protegida (fictícia)")).toBeVisible();
    await expect(carlos.getByText("Você é: Carlos, pessoa submetida à medida (fictício)")).toBeVisible();
  });
  test.afterAll(async () => Promise.all(contextos.map((c) => c.close())));

  test.beforeEach(async () => {
    await demo(agente.request, "reiniciar");
    await expect(ana.getByText(/Medida nº 0012/)).toBeVisible();
    await expect(carlos.getByRole("heading", { name: "Minhas obrigações" })).toBeVisible();
  });

  test("A: encontro no shopping avisa os dois e registra no painel", async () => {
    await abrirCaso0012();
    await demo(agente.request, "iniciar", { cenario: "A", velocidade: 20 });
    await expect(ana.getByText("Possível aproximação.")).toBeVisible({ timeout: 180_000 });
    await expect(carlos.getByText("Você pode estar perto de uma área restrita pela medida. Afaste-se.")).toBeVisible({ timeout: 15_000 });
    expect(await carlos.locator("body").innerText()).not.toMatch(SEM_DISTANCIA);
    expect(await carlos.locator("canvas").count()).toBe(0);
    await expect(agente.getByText("não é violação confirmada")).toBeVisible({ timeout: 10_000 });
    await ana.getByRole("button", { name: "Estou segura" }).click();
    await expect(agente.getByText("Protegida disse que está segura.")).toBeVisible({ timeout: 10_000 });
  });

  test("R: sem internet vira evento retroativo e nenhum celular é avisado", async () => {
    await abrirCaso0012();
    await demo(agente.request, "iniciar", { cenario: "R", velocidade: 20 });
    await demo(agente.request, "falha", { ator: "submetida", tipo: "sem_internet", ativa: true });
    await agente.waitForTimeout(130_000);
    await expect(ana.getByText("Possível aproximação.")).toHaveCount(0);
    await expect(carlos.getByText(/Afaste-se/)).toHaveCount(0);
    await demo(agente.request, "falha", { ator: "submetida", tipo: "sem_internet", ativa: false });
    await expect(agente.getByText("Retroativo")).toBeVisible({ timeout: 15_000 });
    await expect(agente.getByText(/min sem conexão/)).toBeVisible();
  });

  test("C: emergência segurada 3 s sobe para o topo do painel", async () => {
    await agente.goto("/painel");
    await demo(agente.request, "iniciar", { cenario: "C", velocidade: 5 });
    await ana.getByRole("link", { name: "Pedir ajuda" }).click();
    const botao = ana.getByRole("button", { name: /segure para pedir ajuda/i });
    const caixa = (await botao.boundingBox())!;
    await ana.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
    await ana.mouse.down();
    await ana.waitForTimeout(3300);
    await ana.mouse.up();
    await expect(ana.getByText("Pedido enviado (simulação)")).toBeVisible();
    await expect(agente.getByText(/Emergência aberta/)).toBeVisible({ timeout: 10_000 });
  });

  test("um dia da equipe: alerta puxa visita, guarnição registra, painel monta a comunicação", async () => {
    await guarnicao.goto("/guarnicao");
    await expect(guarnicao.getByRole("heading", { name: "Visitas de hoje" })).toBeVisible();
    await agente.goto("/painel/visitas");
    await demo(agente.request, "iniciar", { cenario: "A", velocidade: 20 });
    const lilas1 = agente.locator(".coluna", { has: agente.getByRole("heading", { name: "Guarnição Lilás 1" }) });
    await expect(lilas1.getByText("Extra por alerta")).toBeVisible({ timeout: 180_000 });
    await expect(lilas1.getByText(/Aproximação detectada/)).toBeVisible();

    await guarnicao.getByRole("link", { name: /^Ana/ }).click();
    const grupo = (nome: RegExp) => guarnicao.getByRole("group", { name: nome });
    await grupo(/Encontrou a assistida/).getByRole("button", { name: "Sim" }).click();
    await grupo(/procurou ou ameaçou/).getByRole("button", { name: "Sim" }).click();
    await guarnicao.getByLabel("O que aconteceu").fill("Esteve na porta da casa da mãe hoje cedo.");
    await grupo(/sinais de descumprimento/).getByRole("button", { name: "Sim" }).click();
    await grupo(/Encaminhamento/).getByRole("button", { name: "CREAS" }).click();
    await guarnicao.getByRole("button", { name: "Enviar registro" }).click();
    await expect(guarnicao.getByText("Visita registrada.")).toBeVisible();

    await agente.goto("/painel/comunicacoes");
    await expect(agente.getByText(/MPU 0012\/2026 · Ana/)).toBeVisible();
    await agente.getByRole("button", { name: "Montar comunicação" }).click();
    const documento = agente.getByRole("article", { name: "Prévia do documento" });
    await expect(documento.getByText("MODELO FICTÍCIO · DEMONSTRAÇÃO · SEM VALOR")).toBeVisible();
    await expect(documento.getByText(/não confirmada/)).toBeVisible();
    await agente.getByRole("button", { name: "Registrar envio (simulação)" }).click();
    await expect(agente.getByText("Enviada (simulação)")).toBeVisible();

    expect(await carlos.locator("body").innerText()).not.toMatch(/Casa da mãe|Lilás|guarnição/i);
  });

  test("reiniciar devolve os celulares ao início", async () => {
    await ana.goto("/protegida/relatos");
    await carlos.goto("/submetida/historico");
    await expect(ana.getByRole("heading", { name: "Meus relatos" })).toBeVisible();
    await expect(carlos.getByRole("heading", { name: "Avisos recebidos" })).toBeVisible();
    // o aviso "Sem internet" some quando o websocket conecta
    await expect(ana.getByText("Sem internet")).toHaveCount(0);
    await expect(carlos.getByText("Sem internet")).toHaveCount(0);
    await demo(agente.request, "reiniciar");
    await expect(ana.getByText(/Medida nº 0012/)).toBeVisible();
    await expect(carlos.getByRole("heading", { name: "Minhas obrigações" })).toBeVisible();
  });

  test("o mapa do painel carrega os tiles locais sem erro", async () => {
    const erros: string[] = [];
    let tiles = 0;
    agente.on("console", (m) => m.type() === "error" && erros.push(m.text()));
    agente.on("response", (r) => r.url().includes("/mapa/tiles/") && r.ok() && tiles++);
    await agente.goto("/painel");
    await expect.poll(() => tiles, { timeout: 15_000 }).toBeGreaterThan(0);
    expect(erros.filter((e) => /worker|maplibre|tile/i.test(e))).toEqual([]);
  });

  test("acessibilidade sem violações sérias nas telas principais", async () => {
    for (const [pagina, rota] of [
      [ana, "/protegida"], [ana, "/protegida/emergencia"], [carlos, "/submetida"], [agente, "/painel/assistidas"],
      [agente, "/painel/visitas"], [agente, "/painel/medidas-recebidas"], [agente, "/painel/comunicacoes"], [agente, "/painel/perguntas"],
      [guarnicao, "/guarnicao"],
    ] as const) {
      await pagina.goto(rota);
      await pagina.waitForLoadState("networkidle");
      const r = await new AxeBuilder({ page: pagina }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const serias = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serias.map((v) => `${rota}: ${v.id}`)).toEqual([]);
    }
  });
});
