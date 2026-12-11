---
name: add-exam
description: Onboard a new competitive exam blueprint to rank-predictor by creating a schema-valid JSON config, training LightGBM quantile rank models, and verifying FastAPI and Next.js integration. Use when asked to add, configure, calibrate, or onboard a new exam.
---

# Add Exam (`/add-exam`)

This skill onboards a new competitive exam into `rank-predictor` without writing any hardcoded exam branches in `ml_pipeline/`, `backend/`, or `frontend/`. Always obey [GEMINI.md](../../../GEMINI.md) and [configs/schema.json](../../../configs/schema.json).

## Procedure

### 1. Gather Blueprint Parameters

Collect or confirm:
- `exam_id` (`^[a-z][a-z0-9_]{1,48}$`)
- `display_name`, `short_name`, `conducting_body`, `academic_year`, `total_candidates`, `theme_accent`
- `scoring`: `total_max_marks`, `min_possible_marks`, `correct_marks`, `incorrect_marks`, `rank_scale` (`AIR` or `PERCENTILE_FIRST`)
- `subjects`: list of `{ id, label, max_marks, min_marks, weight, difficulty_sensitivity, tie_breaker_priority }`
- `shifts`: list of `{ id, label, difficulty_index, mean_shift_offset, std_scale, candidate_share }`
- `categories`: list of `{ id, label, population_share, cutoff_percentile, rank_ratio_multiplier }`
- `distribution_profile`: `{ score_curve, top_0_1_percent_marks, top_1_percent_marks, top_10_percent_marks, median_marks, noise_std_marks }`
- `training_config`: `{ synthetic_samples, quantiles: [0.1, 0.5, 0.9], random_seed, lgbm_params }`

### 2. Write & Validate `configs/<exam_id>.json`

Write `configs/<exam_id>.json` and check all invariants:
- Subject `max_marks` sum == `scoring.total_max_marks`
- Subject `min_marks` sum == `scoring.min_possible_marks`
- Subject `weight` sum ≈ `1.0`
- Shift `candidate_share` sum ≈ `1.0`
- Category `population_share` sum ≈ `1.0`
- Anchors strictly ordered: `min_possible_marks <= median_marks < top_10_percent_marks < top_1_percent_marks < top_0_1_percent_marks <= total_max_marks`

Validate via CLI:

```powershell
python -m ml_pipeline.config_loader configs/<exam_id>.json
```

### 3. Train & Serialize `.joblib` Model

Run the generic quantile LightGBM trainer:

```powershell
python -m ml_pipeline.train_all --exam <exam_id>
```

Confirm `models/<exam_id>.joblib` exists and passes calibration checks (`P10 <= P50 <= P90`).

### 4. Verify Backend & Frontend Dynamically

1. If the FastAPI server is running, verify:
   - `GET /api/exams/<exam_id>` shows `model_ready: true`
   - `POST /api/predict/<exam_id>` returns monotonic All-India and Category rank intervals
2. Open the frontend Predictor (`/`) and confirm the new exam renders its subject inputs, shifts, and categories automatically from the config.
3. Alternatively, admins can perform steps 2–3 visually via `/admin` (Admin Exam Manager UI).
