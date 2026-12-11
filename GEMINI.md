# Rank Predictor — Global Workspace Rules & Canonical Exam Schema

These rules apply to every agent, workflow, and skill operating inside `rank-predictor/`.

## 1. Architectural Invariants (Config-Driven Design)

1. **Zero Hardcoded Exam Logic**:
   - `ml_pipeline/`, `backend/`, and `frontend/` MUST NEVER branch on hardcoded `exam_id` strings (`"jee_main"`, `"neet_ug"`, etc.).
   - All exam-specific subjects, mark bounds, shift difficulty normalization parameters, reservation categories, score distributions, and LightGBM hyperparameters MUST come exclusively from `configs/<exam_id>.json`.
2. **Single Source of Truth**:
   - Every exam blueprint MUST validate against [configs/schema.json](./configs/schema.json) and the Pydantic schema in `backend/app/schemas.py` / `ml_pipeline/config_loader.py`.
   - Every active exam blueprint `configs/<exam_id>.json` maps 1:1 to a trained model artifact at `models/<exam_id>.joblib`.
3. **Strict Domain Bounds & Invariants**:
   - `sum(subject.max_marks for subject in subjects)` MUST equal `scoring.total_max_marks` (tolerance `1e-4`).
   - `sum(subject.min_marks for subject in subjects)` MUST equal `scoring.min_possible_marks` (tolerance `1e-4`).
   - `sum(subject.weight for subject in subjects)` MUST equal `1.0` (tolerance `0.02`).
   - `sum(shift.candidate_share for shift in shifts)` MUST equal `1.0` (tolerance `0.02`).
   - `sum(category.population_share for category in categories)` MUST equal `1.0` (tolerance `0.02`).
   - `distribution_profile` anchor marks MUST be strictly non-decreasing:
     `scoring.min_possible_marks <= median_marks < top_10_percent_marks < top_1_percent_marks < top_0_1_percent_marks <= scoring.total_max_marks`.
   - `training_config.quantiles` MUST contain exactly three ascending quantiles `[0.1, 0.5, 0.9]` representing Optimistic (`P10`), Expected (`P50`), and Conservative (`P90`) rank bounds.
4. **Monotonicity & Safety Guarantees at Inference**:
   - Predicted All-India Rank (AIR) intervals MUST satisfy `1 <= optimistic_rank <= expected_rank <= conservative_rank <= total_candidates`.
   - Predicted category ranks MUST satisfy `1 <= category_optimistic <= category_expected <= category_conservative <= optimistic/expected/conservative AIR`.

## 2. Canonical Exam Blueprint JSON Schema

Every `configs/<exam_id>.json` file MUST follow this structure (see `configs/schema.json` for machine validation):

```json
{
  "exam_id": "snake_case_identifier",
  "display_name": "Full Exam Name",
  "short_name": "Short Name",
  "conducting_body": "NTA",
  "academic_year": 2026,
  "total_candidates": 1420000,
  "description": "Concise exam description shown in the UI.",
  "theme_accent": "#2563eb",
  "is_active": true,
  "scoring": {
    "total_max_marks": 300,
    "min_possible_marks": -75,
    "correct_marks": 4,
    "incorrect_marks": -1,
    "rank_scale": "PERCENTILE_FIRST"
  },
  "subjects": [
    {
      "id": "physics",
      "label": "Physics",
      "max_marks": 100,
      "min_marks": -25,
      "weight": 0.3333,
      "difficulty_sensitivity": 1.0,
      "tie_breaker_priority": 2
    }
  ],
  "shifts": [
    {
      "id": "shift_moderate",
      "label": "Balanced / Baseline Shift",
      "difficulty_index": 0.0,
      "mean_shift_offset": 0.0,
      "std_scale": 1.0,
      "candidate_share": 1.0
    }
  ],
  "categories": [
    {
      "id": "GEN",
      "label": "General (UR)",
      "population_share": 0.40,
      "cutoff_percentile": 93.0,
      "rank_ratio_multiplier": 1.0
    }
  ],
  "distribution_profile": {
    "score_curve": "power_tail",
    "top_0_1_percent_marks": 255,
    "top_1_percent_marks": 195,
    "top_10_percent_marks": 115,
    "median_marks": 54,
    "noise_std_marks": 4.5
  },
  "training_config": {
    "synthetic_samples": 35000,
    "quantiles": [0.1, 0.5, 0.9],
    "random_seed": 42,
    "lgbm_params": {
      "n_estimators": 250,
      "learning_rate": 0.05,
      "num_leaves": 31,
      "max_depth": 7,
      "min_child_samples": 30
    }
  }
}
```

## 3. Repository Conventions

- **Configs (`configs/`)**: Validated JSON blueprints (`*.json`, excluding `schema.json`).
- **ML Pipeline (`ml_pipeline/`)**:
  - `data_generator.py`: Generates shift-skewed synthetic marks, percentiles, AIR, and category ranks from an exam config.
  - `shift_normalizer.py`: Computes z-score and equipercentile normalized scores across shifts.
  - `trainer.py`: Fits three LightGBM quantile regressors (`alpha = 0.1, 0.5, 0.9`) over `log1p(air_rank)` plus category calibration curves, and writes `models/<exam_id>.joblib`.
- **Backend (`backend/`)**: FastAPI with Pydantic v2 validation, dynamic config & `.joblib` hot-reload registry, prediction endpoints (`/api/predict/{exam_id}`), and admin CRUD + training endpoints (`/api/admin/exams`).
- **Frontend (`frontend/`)**: Next.js App Router + TypeScript + Tailwind CSS. Dynamic form fields are generated directly from `/api/exams/{exam_id}` metadata—never hardcode subject fields or shifts.
- **Onboarding New Exams**: Always use the `/add-exam` skill (`.agents/skills/add-exam/SKILL.md`) or legacy workflow (`.agent/workflows/add-exam.md`) to author, validate, train, and verify any new exam.
