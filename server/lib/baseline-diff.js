// server/lib/baseline-diff.js
//
// Sprint 0 — Baseline 結果比對純邏輯
// 對應藍圖 SPRINT_0_BLUEPRINT.md §4
//
// 把 AI 批改結果 (ai_result, 來自現役 grading prompt)
// 與 Ground Truth 結果 (truth_result, 來自紅筆照片解析)
// 逐題對齊,找出 mismatch、算出準確度。
//
// 不依賴任何外部資源,純函數,可單獨用 `node server/lib/baseline-diff.js` 跑測試。

/**
 * 比對 AI 批改結果與 Ground Truth,輸出 diff_summary
 *
 * @param {Object} aiResult - 來自 callGradingAPI parsed 結果,需含:
 *                            - score (number)
 *                            - questions: [{ is_correct?, score?, student_answer? }]
 * @param {Object} truthResult - 來自 ground-truth API parsed 結果,需含:
 *                               - total_score (number)
 *                               - questions: [{ judgment: 'correct'|'incorrect'|'uncertain', teacher_correction? }]
 * @returns {Object} diff_summary
 */
export function computeDiff(aiResult, truthResult) {
  const aiQuestions    = aiResult?.questions || aiResult?.result?.questions || [];
  const truthQuestions = truthResult?.questions || [];

  const mismatches = [];
  let aiCorrectCount = 0;
  const totalQuestions = Math.max(aiQuestions.length, truthQuestions.length);

  for (let i = 0; i < totalQuestions; i++) {
    const aiQ    = aiQuestions[i];
    const truthQ = truthQuestions[i];

    if (!aiQ || !truthQ) {
      mismatches.push({
        q_idx: i + 1,
        type: 'missing',
        ai_judgment: aiQ ? 'present' : 'absent',
        truth_judgment: truthQ ? 'present' : 'absent',
      });
      continue;
    }

    // truth uncertain → 不參與準確度計算
    if (truthQ.judgment === 'uncertain') continue;

    // AI 端:is_correct=true 或 points_earned>0 / score>0 → correct
    const aiSays = (aiQ.is_correct || aiQ.points_earned > 0 || aiQ.score > 0)
      ? 'correct'
      : 'incorrect';
    const truthSays = truthQ.judgment;

    if (aiSays === truthSays) {
      aiCorrectCount++;
    } else {
      mismatches.push({
        q_idx: i + 1,
        type: 'judgment_diff',
        ai_judgment: aiSays,
        truth_judgment: truthSays,
        student_answer: aiQ.student_answer,
        teacher_correction: truthQ.teacher_correction,
      });
    }
  }

  // ground truth 拿不到總分時(例如紅筆只圈了題目沒寫總分,
  // 或老師沒劃記但 confidence=uncertain),total_score 會是 null。
  // 這種情況下 score_diff 沒意義,is_perfect_match 改用「逐題沒 mismatch」單一條件。
  const aiScore       = aiResult?.score ?? 0;
  const truthScoreRaw = truthResult?.total_score;
  const truthScoreMissing = truthScoreRaw === null || truthScoreRaw === undefined;

  const scoreDiff = truthScoreMissing
    ? null
    : Math.abs(aiScore - truthScoreRaw);

  const scorePerfectMatch = truthScoreMissing ? null : scoreDiff === 0;

  const isPerfectMatch = truthScoreMissing
    ? mismatches.length === 0
    : mismatches.length === 0 && scoreDiff === 0;

  return {
    total_questions: totalQuestions,
    ai_correct_count: aiCorrectCount,
    question_accuracy_percent: totalQuestions > 0
      ? Math.round((aiCorrectCount / totalQuestions) * 1000) / 10
      : 0,
    score_diff: scoreDiff,
    score_perfect_match: scorePerfectMatch,
    is_perfect_match: isPerfectMatch,
    score_diff_note: truthScoreMissing
      ? 'truth_score not available (uncertain), comparison based on per-question only'
      : null,
    mismatches,
  };
}

/**
 * 從人類逐題複核結果推導 human_truth_score
 *
 * 路線 C (2026-05-20):取代 computeDiff,因為紅筆解析機制已廢止。
 * human_verdict 是「裁判視角」——AI 在這題上的判定本身對不對:
 *   - 'ai_correct' = AI 判得對
 *   - 'ai_wrong'   = AI 判得錯
 *   - 'uncertain'  = 我看不出來(不算入分母)
 * 學生實際對錯要結合 ai_judgment 一起推:
 *   - ai_correct + ai_judgment=correct → 學生對
 *   - ai_correct + ai_judgment=wrong   → 學生錯
 *   - ai_wrong   + ai_judgment=correct → 學生錯
 *   - ai_wrong   + ai_judgment=wrong   → 學生對
 * missed_question_count 視為學生錯(算進分母,不算進分子)。
 *
 * @param {Object} params
 * @param {Array}  params.human_review_questions - [{ q_no, ai_judgment, human_verdict, note? }]
 * @param {number} params.missed_question_count
 * @returns {number|null} 0-100 整數,分母 <=0 時回 null
 */
export function computeHumanTruthScore({ human_review_questions, missed_question_count }) {
  const missed = Number(missed_question_count) || 0;
  let uncertain = 0;
  let studentCorrect = 0;

  for (const q of human_review_questions) {
    if (q.human_verdict === 'uncertain') {
      uncertain += 1;
      continue;
    }
    const aiJudgmentCorrect = q.ai_judgment === 'correct';
    const aiJudgmentRight   = q.human_verdict === 'ai_correct';
    const isStudentCorrect  = aiJudgmentRight ? aiJudgmentCorrect : !aiJudgmentCorrect;
    if (isStudentCorrect) studentCorrect += 1;
  }

  const denominator = human_review_questions.length + missed - uncertain;
  if (denominator <= 0) return null;
  return Math.round((studentCorrect / denominator) * 100);
}

// ───────────────────────────────────────────────
// 內建自我測試 (執行 `node server/lib/baseline-diff.js`)
// ───────────────────────────────────────────────

function assertEqual(actual, expected, name) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`✅ ${name}`);
  } else {
    console.log(`❌ ${name}\n  expected: ${e}\n  actual:   ${a}`);
    process.exitCode = 1;
  }
}

if (process.argv[1]?.endsWith('baseline-diff.js')) {
  // Case 1: 完全相符
  const r1 = computeDiff(
    { score: 100, questions: [{ is_correct: true }, { is_correct: true }] },
    { total_score: 100, questions: [{ judgment: 'correct' }, { judgment: 'correct' }] }
  );
  assertEqual(r1.is_perfect_match, true, 'case 1: 完全相符 → is_perfect_match=true');
  assertEqual(r1.ai_correct_count, 2, 'case 1: ai_correct_count=2');
  assertEqual(r1.score_diff, 0, 'case 1: score_diff=0');

  // Case 2: AI 判對但 truth 是錯 (餘數題 failure mode 範例)
  const r2 = computeDiff(
    { score: 100, questions: [{ is_correct: true, student_answer: '83' }] },
    { total_score: 84, questions: [{ judgment: 'incorrect', teacher_correction: '84' }] }
  );
  assertEqual(r2.is_perfect_match, false, 'case 2: 判斷不一致 → is_perfect_match=false');
  assertEqual(r2.mismatches.length, 1, 'case 2: 1 個 mismatch');
  assertEqual(r2.mismatches[0].type, 'judgment_diff', 'case 2: mismatch.type=judgment_diff');
  assertEqual(r2.mismatches[0].ai_judgment, 'correct', 'case 2: mismatch.ai_judgment=correct');
  assertEqual(r2.mismatches[0].truth_judgment, 'incorrect', 'case 2: mismatch.truth_judgment=incorrect');
  assertEqual(r2.score_diff, 16, 'case 2: score_diff=16');

  // Case 3: truth 是 uncertain 應該被忽略 (不計入準確度)
  const r3 = computeDiff(
    { score: 80, questions: [{ is_correct: true }] },
    { total_score: 80, questions: [{ judgment: 'uncertain' }] }
  );
  assertEqual(r3.ai_correct_count, 0, 'case 3: uncertain 不計入 ai_correct_count');
  assertEqual(r3.mismatches.length, 0, 'case 3: uncertain 不產生 mismatch');

  // Case 4: 題數不對齊 (AI 1 題,truth 2 題)
  const r4 = computeDiff(
    { score: 50, questions: [{ is_correct: true }] },
    { total_score: 100, questions: [{ judgment: 'correct' }, { judgment: 'correct' }] }
  );
  assertEqual(r4.total_questions, 2, 'case 4: total_questions=max(1,2)=2');
  assertEqual(r4.mismatches.find(m => m.q_idx === 2)?.type, 'missing', 'case 4: q=2 → missing');

  // Case 5: 從 ai_result.result.questions 巢狀讀 (現役 grading prompt 的真實結構)
  const r5 = computeDiff(
    {
      score: 85,
      result: {
        mode: 'with_questions',
        questions: [
          { number: '1', is_correct: true, points_earned: 20 },
          { number: '2', is_correct: false, points_earned: 0 },
        ]
      }
    },
    { total_score: 80, questions: [{ judgment: 'correct' }, { judgment: 'incorrect' }] }
  );
  assertEqual(r5.ai_correct_count, 2, 'case 5: 巢狀 result.questions 讀得到');
  assertEqual(r5.score_diff, 5, 'case 5: score_diff=5');

  // Case 6: AI points_earned 而沒 is_correct (現役 prompt 輸出格式)
  const r6 = computeDiff(
    {
      score: 20,
      questions: [
        { points_earned: 20 },     // 算對
        { points_earned: 0 },      // 算錯
      ]
    },
    { total_score: 20, questions: [{ judgment: 'correct' }, { judgment: 'incorrect' }] }
  );
  assertEqual(r6.ai_correct_count, 2, 'case 6: 用 points_earned 推斷對錯');
  assertEqual(r6.is_perfect_match, true, 'case 6: is_perfect_match=true');

  // Case 7: 全部 uncertain (邊界:除以零保護)
  const r7 = computeDiff(
    { score: 0, questions: [{ is_correct: false }] },
    { total_score: 0, questions: [{ judgment: 'uncertain' }] }
  );
  assertEqual(r7.question_accuracy_percent, 0, 'case 7: 全 uncertain → accuracy=0 (沒 divide by 0)');

  // Case 8: truth_score=null + 逐題全對 → is_perfect_match=true (bug 修復:
  //         先前會把 null 當 0,導致 score_diff=100、誤判 is_perfect_match=false)
  const r8 = computeDiff(
    { score: 100, questions: [{ is_correct: true }, { is_correct: true }] },
    { total_score: null, questions: [{ judgment: 'correct' }, { judgment: 'correct' }] }
  );
  assertEqual(r8.is_perfect_match, true, 'case 8: truth_score=null + mismatches=[] → is_perfect_match=true');
  assertEqual(r8.score_diff, null, 'case 8: truth_score=null → score_diff=null (不參與判斷)');
  assertEqual(r8.score_perfect_match, null, 'case 8: truth_score=null → score_perfect_match=null');
  assertEqual(
    r8.score_diff_note,
    'truth_score not available (uncertain), comparison based on per-question only',
    'case 8: score_diff_note 標明判斷依據'
  );

  // Case 9: truth_score=null + 有 mismatch → is_perfect_match=false (per-question 仍把關)
  const r9 = computeDiff(
    { score: 100, questions: [{ is_correct: true }] },
    { total_score: null, questions: [{ judgment: 'incorrect', teacher_correction: '84' }] }
  );
  assertEqual(r9.is_perfect_match, false, 'case 9: truth_score=null + 有 mismatch → is_perfect_match=false');
  assertEqual(r9.score_diff, null, 'case 9: score_diff 仍為 null');
  assertEqual(r9.mismatches.length, 1, 'case 9: 1 個 judgment_diff mismatch');

  // Case 10: truth_score 為數字 → 走原本邏輯,score_diff_note 為 null
  assertEqual(r1.score_diff_note, null, 'case 10 (回測 case 1): truth_score 有值 → score_diff_note=null');

  // ── computeHumanTruthScore 測試 (路線 C, 2026-05-20) ──

  // hr-case 1: 4 題全部 ai_correct + ai_judgment=correct → 學生 4 對 / 分母 4 → 100
  const hr1 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'correct', human_verdict: 'ai_correct' },
      { q_no: 2, ai_judgment: 'correct', human_verdict: 'ai_correct' },
      { q_no: 3, ai_judgment: 'correct', human_verdict: 'ai_correct' },
      { q_no: 4, ai_judgment: 'correct', human_verdict: 'ai_correct' },
    ],
    missed_question_count: 0,
  });
  assertEqual(hr1, 100, 'hr-case 1: 4 對 / 4 → 100');

  // hr-case 2: ai_wrong + ai_judgment=wrong → 學生對(AI 判錯但其實學生對了)
  const hr2 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'wrong', human_verdict: 'ai_wrong' },
    ],
    missed_question_count: 0,
  });
  assertEqual(hr2, 100, 'hr-case 2: ai_wrong+wrong → 學生對 → 100');

  // hr-case 3: ai_wrong + ai_judgment=correct → 學生錯(AI 判對其實學生錯了)
  const hr3 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'correct', human_verdict: 'ai_wrong' },
    ],
    missed_question_count: 0,
  });
  assertEqual(hr3, 0, 'hr-case 3: ai_wrong+correct → 學生錯 → 0');

  // hr-case 4: uncertain 從分母扣掉
  // 3 題:1 對 / 1 錯 / 1 uncertain → 分母 = 3-1 = 2, 分子 = 1 → 50
  const hr4 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'correct', human_verdict: 'ai_correct' },
      { q_no: 2, ai_judgment: 'correct', human_verdict: 'ai_wrong' },
      { q_no: 3, ai_judgment: 'correct', human_verdict: 'uncertain' },
    ],
    missed_question_count: 0,
  });
  assertEqual(hr4, 50, 'hr-case 4: uncertain 不算分母 → 1/2 → 50');

  // hr-case 5: missed_question_count 算分母不算分子
  // 2 題對 + 1 漏判 → 分母 = 2+1 = 3, 分子 = 2 → 67
  const hr5 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'correct', human_verdict: 'ai_correct' },
      { q_no: 2, ai_judgment: 'correct', human_verdict: 'ai_correct' },
    ],
    missed_question_count: 1,
  });
  assertEqual(hr5, 67, 'hr-case 5: 2 對 + 1 漏 → 2/3 → 67');

  // hr-case 6: 分母 <= 0 (全部 uncertain 且無 missed) → null
  const hr6 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'correct', human_verdict: 'uncertain' },
    ],
    missed_question_count: 0,
  });
  assertEqual(hr6, null, 'hr-case 6: 全 uncertain 無 missed → 分母 0 → null');

  // hr-case 7: 真實混合(V2 prompt 範例)
  // 4 題:
  //   q1 ai_correct + correct → 學生對
  //   q2 ai_wrong   + correct → 學生錯
  //   q3 ai_correct + wrong   → 學生錯
  //   q4 uncertain → 從分母扣掉
  // + 1 missed → 學生錯
  // 分母 = 4 + 1 - 1 = 4, 分子 = 1 → 25
  const hr7 = computeHumanTruthScore({
    human_review_questions: [
      { q_no: 1, ai_judgment: 'correct', human_verdict: 'ai_correct' },
      { q_no: 2, ai_judgment: 'correct', human_verdict: 'ai_wrong'   },
      { q_no: 3, ai_judgment: 'wrong',   human_verdict: 'ai_correct' },
      { q_no: 4, ai_judgment: 'correct', human_verdict: 'uncertain'  },
    ],
    missed_question_count: 1,
  });
  assertEqual(hr7, 25, 'hr-case 7: 混合 V2 prompt 範例 → 1/4 → 25');

  if (process.exitCode !== 1) {
    console.log('\nAll baseline-diff tests passed.');
  }
}
