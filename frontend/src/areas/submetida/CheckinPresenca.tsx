import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Info, MapPin } from "lucide-react";
import { registrarCheckin, type Encontro, type Reeducacao } from "../../lib/reeducacao";
import { CARTAO, ROTULO } from "../ui";

type Fase = "parado" | "camera" | "enviando" | "ok" | "quase" | "erro";

/** Check-in anunciado e consentido: a própria pessoa submetida bate o ponto com selfie e localização.
 * A presença só é confirmada automaticamente quando bate local e horário; nunca marca falta por aqui. */
export default function CheckinPresenca({ encontro, aoAtualizar }: { encontro: Encontro; aoAtualizar: (d: Reeducacao) => void }) {
  const [fase, setFase] = useState<Fase>("parado");
  const [erro, setErro] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (fase === "camera" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      const p = videoRef.current.play?.();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  }, [fase]);

  useEffect(() => () => pararCamera(), []);

  function pararCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function abrirCamera() {
    setErro("");
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      setFase("camera");
    } catch {
      setErro("Precisamos da câmera para registrar a presença. Permita o acesso e tente de novo.");
      setFase("erro");
    }
  }

  function capturarSelfie(): string {
    const v = videoRef.current;
    if (!v) return "";
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 640;
    canvas.height = v.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    try {
      return canvas.toDataURL("image/jpeg", 0.7);
    } catch {
      return "";
    }
  }

  function localizacao(): Promise<{ lat: number; lon: number }> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("sem-gps"));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => reject(new Error("sem-permissao")),
        { enableHighAccuracy: true, timeout: 15000 },
      );
    });
  }

  async function baterPonto() {
    setFase("enviando");
    setErro("");
    const selfie = capturarSelfie();
    pararCamera();
    try {
      const { lat, lon } = await localizacao();
      const d = await registrarCheckin(encontro.id, lat, lon, selfie);
      aoAtualizar(d);
      const atual = d.encontros.find((e) => e.id === encontro.id);
      setFase(atual?.presenca === "presente" ? "ok" : "quase");
    } catch {
      setErro("Não consegui ler sua localização. Permita o acesso à localização e tente de novo.");
      setFase("erro");
    }
  }

  const BOTAO = "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold";

  if (fase === "ok")
    return (
      <div className={`${CARTAO} flex items-center gap-3`} role="status">
        <CheckCircle2 className="h-6 w-6 flex-none text-ok" strokeWidth={2} aria-hidden="true" />
        <p className="text-[15px] font-semibold text-texto">Presença confirmada. A equipe e o juiz veem este registro.</p>
      </div>
    );

  if (fase === "quase")
    return (
      <div className={`${CARTAO} flex items-center gap-3`} role="status">
        <Info className="h-6 w-6 flex-none text-alerta" strokeWidth={2} aria-hidden="true" />
        <p className="text-[15px] text-texto">Registramos seu ponto. Como ficou fora do local ou do horário, a equipe vai conferir.</p>
      </div>
    );

  return (
    <div className={CARTAO}>
      <div className="flex items-center gap-2">
        <MapPin className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
        <span className={ROTULO}>Registrar presença</span>
      </div>

      {fase === "camera" ? (
        <>
          <video ref={videoRef} playsInline muted aria-label="Câmera para a selfie"
            className="mt-3 aspect-[3/4] w-full rounded-[14px] bg-black object-cover" />
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={baterPonto} className={`${BOTAO} flex-1 bg-primaria text-white`}>
              <Camera className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" /> Bater ponto agora
            </button>
            <button type="button" onClick={() => { pararCamera(); setFase("parado"); }}
              className={`${BOTAO} border border-borda bg-superficie text-texto`}>Cancelar</button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-[14px] text-texto">Você está no horário do encontro. Bata o ponto para confirmar que chegou.</p>
          <p className="mt-1 flex items-start gap-1.5 text-[12.5px] text-suave">
            <Info className="mt-0.5 h-3.5 w-3.5 flex-none" strokeWidth={2} aria-hidden="true" />
            Ao registrar, você envia uma selfie e sua localização deste momento. Serve para confirmar o comparecimento.
          </p>
          {fase === "erro" && <p className="mt-2 text-[13px] font-medium text-alerta" role="alert">{erro}</p>}
          <button type="button" onClick={abrirCamera} disabled={fase === "enviando"}
            className={`${BOTAO} mt-3 w-full bg-primaria text-white disabled:opacity-60`}>
            <Camera className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            {fase === "enviando" ? "Enviando…" : fase === "erro" ? "Tentar de novo" : "Registrar presença"}
          </button>
        </>
      )}
    </div>
  );
}
