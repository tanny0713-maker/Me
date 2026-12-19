// Turn a typed food description ("2 eggs on toast, 250 ml oat latte") into
// an estimate of kcal and macros. The page asks Claude (the `sample`
// capability) with foodPrompt() and checks the answer with readEstimate().

export function foodPrompt(text) {
  return [
    'You estimate nutrition for a food log. Estimate the total for everything described,',
    'using the amounts given; where no amount is given, assume one typical adult serving',
    '(Hong Kong / Asian cafe portions are fine where it fits).',
    'Answer with JSON only, no other text:',
    '{"name": short tidy name of the meal, "kcal": number, "protein": grams, "carbs": grams, "fat": grams,',
    ' "note": very short note on the portion you assumed}',
    'Round grams to whole numbers. If the text is not a food or drink, answer {"error": "not food"}.',
    '',
    `Food: ${String(text).slice(0, 300)}`,
  ].join('\n');
}

const clamp = (v, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n)) : null;
};

/**
 * Check Claude's answer. Returns { name, kcal, protein, carbs, fat, note }
 * or null when it is not a usable estimate. kcal is kept consistent with the
 * macros: if it is missing or far off, it is worked out from them.
 */
export function readEstimate(value) {
  if (!value || typeof value !== 'object' || value.error) return null;
  const protein = clamp(value.protein, 400);
  const carbs = clamp(value.carbs, 800);
  const fat = clamp(value.fat, 400);
  if (protein === null || carbs === null || fat === null) return null;
  const fromMacros = protein * 4 + carbs * 4 + fat * 9;
  let kcal = clamp(value.kcal, 6000);
  if (kcal === null || Math.abs(kcal - fromMacros) > Math.max(60, fromMacros * 0.25)) kcal = Math.round(fromMacros);
  if (kcal === 0 && fromMacros === 0) return { name: tidy(value.name), kcal: 0, protein: 0, carbs: 0, fat: 0, note: tidy(value.note) };
  return { name: tidy(value.name), kcal, protein, carbs, fat, note: tidy(value.note) };
}

const tidy = (s) => (typeof s === 'string' ? s.trim().slice(0, 120) : '');
