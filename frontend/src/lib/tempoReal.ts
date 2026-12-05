import { useEffect, useRef, useState } from "react";

export type Mensagem = { tipo: string; [chave: string]: unknown };

const ESPERAS_MS = [1000, 2000, 4000, 8000, 10000];
const PING_MS = 25000;
const PONG_MS = 10000; // sem pong nesse prazo, a conexão é tratada como morta

/** Websocket do próprio usuário. Reconecta sozinho (1, 2, 4, 8 e no máximo 10 s) e pede ressincronização ao voltar. */
export function useTempoReal(aoMensagem: (m: Mensagem) => void, aoReconectar: () => void) {
  const [conectado, setConectado] = useState(false);
  const cbMensagem = useRef(aoMensagem);
  const cbReconectar = useRef(aoReconectar);
  cbMensagem.current = aoMensagem;
  cbReconectar.current = aoReconectar;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let tentativa = 0;
    let jaAbriu = false;
    let ativo = true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let semPong: ReturnType<typeof setTimeout> | undefined;

    const agendar = (ms: number) => {
      clearTimeout(espera);
      espera = setTimeout(conectar, ms);
    };
    const derrubar = (imediato = false) => {
      // conexão morta (Wi-Fi piscou) ou rede voltou: abandona esta e abre outra
      clearInterval(ping);
      clearTimeout(semPong);
      if (ws) {
        ws.onclose = null;
        ws.onmessage = null;
        try {
          ws.close();
        } catch {
          /* já fechada */
        }
      }
      setConectado(false);
      if (!ativo) return;
      if (imediato) tentativa = 0;
      const ms = imediato ? 0 : ESPERAS_MS[Math.min(tentativa, ESPERAS_MS.length - 1)];
      tentativa += 1;
      agendar(ms);
    };
    const pingar = () => {
      ws?.send(JSON.stringify({ tipo: "ping" }));
      clearTimeout(semPong);
      semPong = setTimeout(() => derrubar(), PONG_MS);
    };
    const aoOnline = () => derrubar(true);
    const aoVisivel = () => {
      if (document.visibilityState === "visible" && ws?.readyState === 1) pingar();
    };
    window.addEventListener("online", aoOnline);
    document.addEventListener("visibilitychange", aoVisivel);

    const conectar = () => {
      const protocolo = window.location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${protocolo}://${window.location.host}/ws/`);
      ws.onopen = () => {
        setConectado(true);
        tentativa = 0;
        if (jaAbriu) cbReconectar.current();
        jaAbriu = true;
        clearInterval(ping);
        ping = setInterval(pingar, PING_MS);
      };
      ws.onmessage = (e) => {
        clearTimeout(semPong); // qualquer mensagem prova que a conexão está viva
        const m = JSON.parse(e.data) as Mensagem;
        if (m.tipo !== "pong") cbMensagem.current(m);
      };
      ws.onclose = () => derrubar();
    };
    conectar();
    return () => {
      ativo = false;
      clearTimeout(espera);
      clearInterval(ping);
      clearTimeout(semPong);
      window.removeEventListener("online", aoOnline);
      document.removeEventListener("visibilitychange", aoVisivel);
      if (ws) ws.onclose = null;
      ws?.close();
    };
  }, []);

  return { conectado };
}
