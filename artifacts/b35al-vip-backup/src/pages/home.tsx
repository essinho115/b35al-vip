import { useEffect, useMemo, useState } from "react";

type Spin = {
  signalId: string | null;
  gameId: string | null;
  number: number;
  color: "red" | "black" | "white" | string;
  receivedAt: string;
};

type ConnectionStatus = {
  connected: boolean;
  connecting: boolean;
  lastEventAt: string | null;
  error: string | null;
  totalSpins: number;
};

type SpinsResponse = {
  total: number;
  spins: Spin[];
};

function colorLabel(color: string): string {
  if (color === "red") return "Vermelho";
  if (color === "black") return "Preto";
  if (color === "white") return "Branco";
  return color;
}

function ballClass(color: string): string {
  if (color === "red") return "bg-red-600";
  if (color === "black") return "bg-zinc-950";
  if (color === "white") return "bg-white text-zinc-950 border border-zinc-300";
  return "bg-zinc-600";
}

function formatDate(value: string | null): string {
  if (!value) return "Aguardando";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(value));
}

export default function Home() {
  const [status, setStatus] = useState<ConnectionStatus>({
    connected: false,
    connecting: false,
    lastEventAt: null,
    error: null,
    totalSpins: 0,
  });

  const [spins, setSpins] = useState<Spin[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadData(): Promise<void> {
    try {
      const [statusResponse, spinsResponse] = await Promise.all([
        fetch("/api/double-famble/status", {
          cache: "no-store",
        }),
        fetch("/api/double-famble/spins?limit=100", {
          cache: "no-store",
        }),
      ]);

      if (!statusResponse.ok) {
        throw new Error(`Status HTTP ${statusResponse.status}`);
      }

      if (!spinsResponse.ok) {
        throw new Error(`Spins HTTP ${spinsResponse.status}`);
      }

      const statusData =
        (await statusResponse.json()) as ConnectionStatus;

      const spinsData =
        (await spinsResponse.json()) as SpinsResponse;

      setStatus(statusData);
      setSpins(spinsData.spins);
    } catch (error) {
      setStatus((current) => ({
        ...current,
        connected: false,
        connecting: false,
        error:
          error instanceof Error
            ? error.message
            : "Erro desconhecido ao carregar os dados.",
      }));
    } finally {
      setLoading(false);
    }
  }

  async function connect(): Promise<void> {
    setStatus((current) => ({
      ...current,
      connecting: true,
      error: null,
    }));

    try {
      const response = await fetch(
        "/api/double-famble/connect",
        {
          method: "POST",
        },
      );

      if (!response.ok) {
        throw new Error(`Falha ao conectar: HTTP ${response.status}`);
      }

      await loadData();
    } catch (error) {
      setStatus((current) => ({
        ...current,
        connected: false,
        connecting: false,
        error:
          error instanceof Error
            ? error.message
            : "Erro desconhecido ao conectar.",
      }));
    }
  }

  async function disconnect(): Promise<void> {
    try {
      const response = await fetch(
        "/api/double-famble/disconnect",
        {
          method: "POST",
        },
      );

      if (!response.ok) {
        throw new Error(`Falha ao desconectar: HTTP ${response.status}`);
      }

      await loadData();
    } catch (error) {
      setStatus((current) => ({
        ...current,
        error:
          error instanceof Error
            ? error.message
            : "Erro desconhecido ao desconectar.",
      }));
    }
  }

  useEffect(() => {
    void loadData();

    const interval = window.setInterval(() => {
      void loadData();
    }, 3000);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  const latestSpin = spins[0] ?? null;

  const counts = useMemo(() => {
    return spins.reduce(
      (total, spin) => {
        if (spin.color === "red") total.red += 1;
        if (spin.color === "black") total.black += 1;
        if (spin.color === "white") total.white += 1;
        return total;
      },
      {
        red: 0,
        black: 0,
        white: 0,
      },
    );
  }, [spins]);

  return (
    <main className="min-h-screen bg-zinc-950 text-white">
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-8">
        <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-emerald-400">
              B35AL VIP
            </p>

            <h1 className="mt-1 text-3xl font-bold">
              Double Famble ao vivo
            </h1>

            <p className="mt-2 text-sm text-zinc-400">
              Coleta limpa dos resultados em tempo real
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void connect()}
              disabled={status.connected || status.connecting}
              className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status.connecting ? "Conectando..." : "Conectar"}
            </button>

            <button
              type="button"
              onClick={() => void disconnect()}
              disabled={!status.connected}
              className="rounded-xl bg-red-600 px-5 py-3 font-semibold transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Desconectar
            </button>
          </div>
        </header>

        {status.error && (
          <section className="mb-6 rounded-2xl border border-red-900 bg-red-950/50 p-4 text-red-200">
            <strong>Erro:</strong> {status.error}
          </section>
        )}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <p className="text-sm text-zinc-400">Conexão</p>

            <div className="mt-3 flex items-center gap-3">
              <span
                className={`h-3 w-3 rounded-full ${
                  status.connected
                    ? "bg-emerald-500"
                    : status.connecting
                      ? "bg-yellow-500"
                      : "bg-red-500"
                }`}
              />

              <strong className="text-xl">
                {status.connected
                  ? "Conectado"
                  : status.connecting
                    ? "Conectando"
                    : "Desconectado"}
              </strong>
            </div>
          </article>

          <article className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <p className="text-sm text-zinc-400">
              Giros armazenados
            </p>

            <strong className="mt-3 block text-3xl">
              {status.totalSpins}
            </strong>
          </article>

          <article className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <p className="text-sm text-zinc-400">
              Último evento
            </p>

            <strong className="mt-3 block text-base">
              {formatDate(status.lastEventAt)}
            </strong>
          </article>

          <article className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <p className="text-sm text-zinc-400">
              Último resultado
            </p>

            {latestSpin ? (
              <div className="mt-3 flex items-center gap-3">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold ${ballClass(
                    latestSpin.color,
                  )}`}
                >
                  {latestSpin.number}
                </span>

                <div>
                  <strong className="block">
                    {colorLabel(latestSpin.color)}
                  </strong>

                  <span className="text-xs text-zinc-400">
                    Jogo {latestSpin.gameId ?? "sem ID"}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-zinc-400">
                Aguardando giro
              </p>
            )}
          </article>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-3">
          <article className="rounded-2xl border border-red-900/70 bg-red-950/30 p-5">
            <p className="text-sm text-red-300">Vermelhos</p>
            <strong className="mt-2 block text-3xl">
              {counts.red}
            </strong>
          </article>

          <article className="rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <p className="text-sm text-zinc-300">Pretos</p>
            <strong className="mt-2 block text-3xl">
              {counts.black}
            </strong>
          </article>

          <article className="rounded-2xl border border-zinc-300 bg-white p-5 text-zinc-950">
            <p className="text-sm text-zinc-600">Brancos</p>
            <strong className="mt-2 block text-3xl">
              {counts.white}
            </strong>
          </article>
        </section>

        <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">
                Histórico recente
              </h2>

              <p className="text-sm text-zinc-400">
                Atualização automática a cada 3 segundos
              </p>
            </div>

            <span className="rounded-lg bg-zinc-800 px-3 py-1 text-sm text-zinc-300">
              {spins.length} resultados
            </span>
          </div>

          {loading ? (
            <p className="py-10 text-center text-zinc-400">
              Carregando...
            </p>
          ) : spins.length === 0 ? (
            <p className="py-10 text-center text-zinc-400">
              Nenhum giro recebido ainda.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
              {spins.map((spin) => (
                <article
                  key={`${spin.gameId}-${spin.signalId}`}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-center"
                >
                  <span
                    className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full font-bold ${ballClass(
                      spin.color,
                    )}`}
                  >
                    {spin.number}
                  </span>

                  <p className="mt-2 text-xs text-zinc-400">
                    {new Intl.DateTimeFormat("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    }).format(new Date(spin.receivedAt))}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
