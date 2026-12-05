export function EstadoRede({ conectado }: { conectado: boolean }) {
  if (conectado) return null;
  return (
    <p className="estado-rede" role="alert">
      Sem internet
    </p>
  );
}
