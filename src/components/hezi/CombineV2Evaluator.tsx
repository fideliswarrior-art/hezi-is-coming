import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Play, RotateCcw, Square } from "lucide-react";
import type { MissTag, OvrV2MissPattern, OvrV2Raw } from "@/lib/hezi/store";
import { C } from "@/components/hezi/shared";

interface InlineTimerProps {
  value: number | null;
  onChange: (val: number | null) => void;
  placeholder?: string;
}

function InlineStopwatch({ value, onChange, placeholder = "0.00" }: InlineTimerProps) {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startRef.current);
    }, 35);
    return () => window.clearInterval(id);
  }, [running]);

  const toggle = () => {
    if (!running) {
      startRef.current = Date.now() - elapsedMs;
      setRunning(true);
    } else {
      const totalSec = Number(((Date.now() - startRef.current) / 1000).toFixed(2));
      setRunning(false);
      setElapsedMs(totalSec * 1000);
      onChange(totalSec);
    }
  };

  const reset = () => {
    setRunning(false);
    setElapsedMs(0);
    onChange(null);
  };

  const displaySec = running ? (elapsedMs / 1000).toFixed(2) : value !== null ? value.toFixed(2) : "";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 bg-[#F4F5F7] border border-[#EAEBEF] rounded-xl px-2.5 py-1.5">
        <input
          type="number"
          step="0.01"
          min="0.1"
          max="120"
          value={running ? displaySec : value ?? ""}
          readOnly={running}
          onChange={(e) => {
            const raw = e.target.value;
            if (!raw) {
              onChange(null);
              return;
            }
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) onChange(parsed);
          }}
          placeholder={placeholder}
          className="w-20 bg-transparent text-sm font-black text-[#111317] outline-none n"
        />
        <span className="text-[11px] font-bold text-[#6E7381]">s</span>
      </div>
      <button
        type="button"
        onClick={toggle}
        className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
          running
            ? "bg-[#EF4444] text-white"
            : "bg-[#111317] text-white hover:bg-[#FF5400]"
        }`}
      >
        {running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        {running ? "Parar" : "Iniciar"}
      </button>
      <button
        type="button"
        onClick={reset}
        title="Zerar"
        className="p-1.5 rounded-xl bg-[#F4F5F7] text-[#6E7381] hover:text-[#111317] transition"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

interface StepperProps {
  label: string;
  value: number | null;
  max: number;
  onChange: (val: number | null) => void;
}

function ScoreStepper({ label, value, max, onChange }: StepperProps) {
  return (
    <div className="flex items-center justify-between gap-2 bg-[#F4F5F7] rounded-xl px-3 py-2">
      <span className="text-xs font-bold text-[#111317]">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(value === null ? 0 : Math.max(0, value - 1))}
          className="w-7 h-7 rounded-lg bg-white border border-[#EAEBEF] font-black text-sm text-[#111317] hover:border-[#FF5400]"
        >
          -
        </button>
        <span className="w-11 text-center font-black text-sm text-[#FF5400] n">
          {value === null ? "—" : `${value}/${max}`}
        </span>
        <button
          type="button"
          onClick={() => onChange(value === null ? 1 : Math.min(max, value + 1))}
          className="w-7 h-7 rounded-lg bg-white border border-[#EAEBEF] font-black text-sm text-[#111317] hover:border-[#FF5400]"
        >
          +
        </button>
        {value !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-[10px] font-bold text-[#6E7381] hover:text-[#EF4444] ml-1"
            title="Limpar"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}

const MISS_CHIPS: Array<{ tag: MissTag; label: string }> = [
  { tag: "curto", label: "Curto" },
  { tag: "longo", label: "Longo" },
  { tag: "esquerda", label: "Esq." },
  { tag: "direita", label: "Dir." },
];

function MissTagRow({
  selected,
  onSelect,
}: {
  selected?: MissTag | null;
  onSelect: (tag: MissTag | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className="text-[10px] font-extrabold uppercase text-[#6E7381] mr-1">
        Erro predominante:
      </span>
      {MISS_CHIPS.map((c) => {
        const active = selected === c.tag;
        return (
          <button
            key={c.tag}
            type="button"
            onClick={() => onSelect(active ? null : c.tag)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
              active
                ? "bg-[#FF5400] text-white"
                : "bg-[#F4F5F7] text-[#6E7381] hover:text-[#111317]"
            }`}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

interface CombineV2EvaluatorProps {
  rawV2: OvrV2Raw;
  missPattern: OvrV2MissPattern;
  onChangeRaw: (patch: Partial<OvrV2Raw>) => void;
  onChangeMiss: (patch: Partial<OvrV2MissPattern>) => void;
}

export function CombineV2Evaluator({
  rawV2,
  missPattern,
  onChangeRaw,
  onChangeMiss,
}: CombineV2EvaluatorProps) {
  const t5Asym =
    typeof rawV2.t5_finishRight === "number" &&
    typeof rawV2.t5_finishLeft === "number" &&
    Math.abs(rawV2.t5_finishRight - rawV2.t5_finishLeft) > 2;

  const t6Asym =
    typeof rawV2.t6_passRight === "number" &&
    typeof rawV2.t6_passLeft === "number" &&
    Math.abs(rawV2.t6_passRight - rawV2.t6_passLeft) > 1;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {/* T1 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T1 · Salto Vertical (cm)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Físico
          </span>
        </div>
        <p className="text-[11px] text-[#6E7381]">
          Alcance em pé na parede vs. toque máximo no salto, em cm.
        </p>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={10}
            max={150}
            value={rawV2.t1_verticalJumpCm ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              onChangeRaw({ t1_verticalJumpCm: v ? Number(v) : null });
            }}
            placeholder="Ex: 58"
            className="w-24 bg-[#F4F5F7] border border-[#EAEBEF] rounded-xl px-3 py-1.5 text-sm font-black text-[#111317] outline-none n"
          />
          <button
            type="button"
            onClick={() =>
              onChangeRaw({
                t1_verticalJumpCm: Math.max(10, (rawV2.t1_verticalJumpCm ?? 50) - 1),
              })
            }
            className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] text-xs font-black"
          >
            -1
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeRaw({
                t1_verticalJumpCm: Math.min(150, (rawV2.t1_verticalJumpCm ?? 50) + 1),
              })
            }
            className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] text-xs font-black"
          >
            +1
          </button>
          {rawV2.t1_verticalJumpCm !== null && (
            <button
              type="button"
              onClick={() => onChangeRaw({ t1_verticalJumpCm: null })}
              className="text-xs font-bold text-[#6E7381] hover:text-[#EF4444]"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* T2 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T2 · Sprint 3/4 de Quadra (s)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Físico
          </span>
        </div>
        <InlineStopwatch
          value={rawV2.t2_sprint34Sec}
          onChange={(v) => onChangeRaw({ t2_sprint34Sec: v })}
          placeholder="3.55"
        />
      </div>

      {/* T3 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T3 · Lane Agility / Box Drill (s)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Defesa
          </span>
        </div>
        <InlineStopwatch
          value={rawV2.t3_laneAgilitySec}
          onChange={(v) => onChangeRaw({ t3_laneAgilitySec: v })}
          placeholder="12.10"
        />
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeRaw({
                  t3_laneAgilityPenalties: rawV2.t3_laneAgilityPenalties + 1,
                })
              }
              className="px-2.5 py-1 rounded-lg bg-[#FFF4EE] text-[#FF5400] text-[11px] font-extrabold"
            >
              +1 Falha (+1.0s){rawV2.t3_laneAgilityPenalties > 0 ? ` · ${rawV2.t3_laneAgilityPenalties}` : ""}
            </button>
            {rawV2.t3_laneAgilityPenalties > 0 && (
              <button
                type="button"
                onClick={() =>
                  onChangeRaw({
                    t3_laneAgilityPenalties: Math.max(0, rawV2.t3_laneAgilityPenalties - 1),
                  })
                }
                className="px-2 py-1 rounded-lg bg-[#F4F5F7] text-xs font-bold"
              >
                -
              </button>
            )}
          </div>
          {rawV2.t3_laneAgilitySec !== null && (
            <span className="text-[11px] font-bold text-[#6E7381] n">
              Efetivo: {(rawV2.t3_laneAgilitySec + rawV2.t3_laneAgilityPenalties).toFixed(2)}s
            </span>
          )}
        </div>
      </div>

      {/* T4 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T4 · Slalom Drible em Velocidade (s)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Controle de Bola
          </span>
        </div>
        <InlineStopwatch
          value={rawV2.t4_slalomSec}
          onChange={(v) => onChangeRaw({ t4_slalomSec: v })}
          placeholder="13.40"
        />
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeRaw({ t4_slalomDrops: rawV2.t4_slalomDrops + 1 })
              }
              className="px-2.5 py-1 rounded-lg bg-[#FFF4EE] text-[#FF5400] text-[11px] font-extrabold"
            >
              +1 Perda (+1.5s){rawV2.t4_slalomDrops > 0 ? ` · ${rawV2.t4_slalomDrops}` : ""}
            </button>
            {rawV2.t4_slalomDrops > 0 && (
              <button
                type="button"
                onClick={() =>
                  onChangeRaw({
                    t4_slalomDrops: Math.max(0, rawV2.t4_slalomDrops - 1),
                  })
                }
                className="px-2 py-1 rounded-lg bg-[#F4F5F7] text-xs font-bold"
              >
                -
              </button>
            )}
          </div>
          {rawV2.t4_slalomSec !== null && (
            <span className="text-[11px] font-bold text-[#6E7381] n">
              Efetivo: {(rawV2.t4_slalomSec + rawV2.t4_slalomDrops * 1.5).toFixed(2)}s
            </span>
          )}
        </div>
      </div>

      {/* T5 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T5 · Finalização Bilateral (0–10)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Finalização
          </span>
        </div>
        <div className="space-y-1.5">
          <ScoreStepper
            label="Mão Direita"
            value={rawV2.t5_finishRight}
            max={10}
            onChange={(v) => onChangeRaw({ t5_finishRight: v })}
          />
          <ScoreStepper
            label="Mão Esquerda"
            value={rawV2.t5_finishLeft}
            max={10}
            onChange={(v) => onChangeRaw({ t5_finishLeft: v })}
          />
        </div>
        {t5Asym && (
          <p className="text-[11px] font-bold text-[#B45309] flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Assimetria &gt; 2 acertos detectada
          </p>
        )}
      </div>

      {/* T6 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T6 · Passe Alvo em Movimento (0–5)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Criação
          </span>
        </div>
        <div className="space-y-1.5">
          <ScoreStepper
            label="Mão Direita"
            value={rawV2.t6_passRight}
            max={5}
            onChange={(v) => onChangeRaw({ t6_passRight: v })}
          />
          <ScoreStepper
            label="Mão Esquerda"
            value={rawV2.t6_passLeft}
            max={5}
            onChange={(v) => onChangeRaw({ t6_passLeft: v })}
          />
        </div>
        {t6Asym && (
          <p className="text-[11px] font-bold text-[#B45309] flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Assimetria &gt; 1 acerto detectada
          </p>
        )}
      </div>

      {/* T7 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T7 · Read &amp; React 0,5s (0–10)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            QI de Jogo
          </span>
        </div>
        <p className="text-[11px] text-[#6E7381]">
          5 estímulos visuais + 5 leituras 2x1 em &lt; 0,5s.
        </p>
        <ScoreStepper
          label="Leituras corretas"
          value={rawV2.t7_readReact}
          max={10}
          onChange={(v) => onChangeRaw({ t7_readReact: v })}
        />
      </div>

      {/* T8 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T8 · 5 Spots Meia Distância (0–10)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Arremesso
          </span>
        </div>
        <ScoreStepper
          label="Acertos"
          value={rawV2.t8_midRange}
          max={10}
          onChange={(v) => onChangeRaw({ t8_midRange: v })}
        />
        <MissTagRow
          selected={missPattern.mid}
          onSelect={(tag) => onChangeMiss({ mid: tag })}
        />
      </div>

      {/* T9 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T9 · 5 Spots 3 Pontos (0–10)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Arremesso
          </span>
        </div>
        <ScoreStepper
          label="Acertos"
          value={rawV2.t9_threePt}
          max={10}
          onChange={(v) => onChangeRaw({ t9_threePt: v })}
        />
        <MissTagRow
          selected={missPattern.three}
          onSelect={(tag) => onChangeMiss({ three: tag })}
        />
      </div>

      {/* T10 */}
      <div className={C + " p-3.5 space-y-2"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-xs text-[#111317]">
            T10 · Lance Livre sob Fadiga (0–10)
          </p>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
            Arremesso
          </span>
        </div>
        <ScoreStepper
          label="Acertos"
          value={rawV2.t10_freeThrow}
          max={10}
          onChange={(v) => onChangeRaw({ t10_freeThrow: v })}
        />
        <MissTagRow
          selected={missPattern.ft}
          onSelect={(tag) => onChangeMiss({ ft: tag })}
        />
      </div>
    </div>
  );
}
