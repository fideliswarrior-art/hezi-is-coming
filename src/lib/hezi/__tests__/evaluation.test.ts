import test from "node:test";
import assert from "node:assert/strict";
import {
  CATS,
  W,
  baseSub,
  buildV2Diagnostics,
  calcMiniOvr,
  computeServerOvrV2Evaluation,
  nano,
  ovr,
  sessao,
  type HeziUser,
} from "../store.ts";

test("escala nano(0..20) mapeia corretamente para 50..99", () => {
  assert.equal(nano(0), 50);
  assert.equal(nano(20), 99);
});

test("pesos W das 7 categorias somam exatamente 1.00", () => {
  const sum = Object.values(W).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test("ovr(baseSub) retorna 65", () => {
  assert.equal(ovr(baseSub), 65);
});

test("calcMiniOvr e sessao calculam corretamente com mao dominante", () => {
  const arrCat = CATS.find((c) => c.k === "arr")!;
  const rPerfect: Record<string, number> = {};
  for (const c of CATS) {
    for (const [k] of c.n) rPerfect[k] = 20;
  }
  assert.equal(calcMiniOvr(arrCat.mini[0], rPerfect), 99);
  assert.equal(sessao(arrCat, rPerfect, "destro"), 99);

  const banCat = CATS.find((c) => c.k === "ban")!;
  const rAsym: Record<string, number> = { flo: 10, bd: 20, brd: 20, be: 2, bre: 2 };
  const scoreDestro = sessao(banCat, rAsym, "destro");
  const scoreCanhoto = sessao(banCat, rAsym, "canhoto");
  assert.ok(scoreDestro > scoreCanhoto);
});

test("Combine v2 estreia respeita teto [55, 78] e ignora campos null sem penalizar", () => {
  const rookie: HeziUser = {
    id: 999,
    tipo: "aluno",
    nome: "Teste Rookie",
    hp: 0,
    dominantHand: "destro",
  };
  const res = computeServerOvrV2Evaluation(rookie, {
    t1_verticalJumpCm: 85,
    t5_finishRight: 10,
    t5_finishLeft: null,
  });
  assert.equal(res.nextSub.fis, 78);
  assert.equal(res.nextSub.ban, 78);
  assert.equal(res.nextSub.arr, 65);
  assert.ok(res.nextOvr >= 55 && res.nextOvr <= 78);
});

test("Combine v2 2a+ avaliacao aplica EMA 70/30 e teto +5 OVR", () => {
  const vet: HeziUser = {
    id: 1000,
    tipo: "aluno",
    nome: "Teste Vet",
    hp: 100,
    dominantHand: "destro",
    sub: { ...baseSub },
    evalHistory: [
      {
        id: "eval-1",
        version: 2,
        date: "01/11/2026",
        cycle: "Combine v2",
        prevOvr: 65,
        nextOvr: 65,
        sub: { ...baseSub },
      },
    ],
  };
  const res = computeServerOvrV2Evaluation(vet, {
    t1_verticalJumpCm: 85,
    t2_sprint34Sec: 3.1,
    t3_laneAgilitySec: 10.8,
    t4_slalomSec: 10.5,
    t5_finishRight: 10,
    t5_finishLeft: 10,
    t6_passRight: 5,
    t6_passLeft: 5,
    t7_readReact: 10,
    t8_midRange: 9,
    t9_threePt: 8,
    t10_freeThrow: 10,
  });
  assert.ok(res.nextOvr - res.prevOvr <= 5);
  assert.ok(res.nextOvr > res.prevOvr);
});

test("buildV2Diagnostics gera dicas de Hal Wissel e assimetria", () => {
  const tips = buildV2Diagnostics(
    {
      t1_verticalJumpCm: null,
      t2_sprint34Sec: null,
      t3_laneAgilitySec: null,
      t3_laneAgilityPenalties: 0,
      t4_slalomSec: null,
      t4_slalomDrops: 0,
      t5_finishRight: 9,
      t5_finishLeft: 4,
      t6_passRight: 5,
      t6_passLeft: 2,
      t7_readReact: null,
      t8_midRange: 4,
      t9_threePt: 3,
      t10_freeThrow: 6,
    },
    { three: "curto", mid: "direita" },
  );
  const codes = tips.map((t) => t.code);
  assert.ok(codes.includes("miss_short"));
  assert.ok(codes.includes("miss_lateral"));
  assert.ok(codes.includes("asym_finish"));
  assert.ok(codes.includes("asym_pass"));
});
