---
description: Reusable Antigravity workflow to onboard a new competitive exam blueprint, validate its JSON schema, train its LightGBM quantile rank models, and verify API & UI integration.
---

# Add Exam Workflow (`/add-exam`)

Follow these steps strictly whenever onboarding a new competitive exam to `rank-predictor`. Every rule in `GEMINI.md` and `configs/schema.json` applies.

## Inputs to Gather

Before generating a blueprint, collect or confirm:
1. **`exam_id`**: `snake_case` identifier (e.g., `gate_cs`, `cuet_ug`, `cat`).
2. **Metadata**: `display_name`, `short_name`, `conducting_body`, `academic_year`, `total_candidates`, `theme_accent`.
3. **Scoring Rules**: `total_max_marks`, `min_possible_marks`, `correct_marks`, `incorrect_marks`, `rank_scale` (`AIR` or `PERCENTILE_FIRST`).
4. **Subjects**: Each subject's `id`, `label`, `max_marks`, `min_marks`, `weight`, `difficulty_sensitivity`, and `tie_breaker_priority`.
5. **Shifts**: At least one shift (with `id`, `label`, `difficulty_index`, `mean_shift_offset`, `std_scale`, `candidate_share`).
6. **Categories**: Reservation categories (`GEN`, `GEN_EWS`, `OBC_NCL`, `SC`, `ST`, etc.) with `population_share`, `cutoff_percentile`, and `rank_ratio_multiplier`.
7. **Distribution Anchors**: `score_curve`, `top_0_1_percent_marks`, `top_1_percent_marks`, `top_10_percent_marks`, `median_marks`, `noise_std_marks`.

## Step 1: Author the Blueprint JSON

Create `configs/<exam_id>.json` adhering strictly to `configs/schema.json` and the invariants in `GEMINI.md`:
- `sum(subject.max_marks) == scoring.total_max_marks`
- `sum(subject.min_marks) == scoring.min_possible_marks`
- `sum(subject.weight) ≈ 1.0`
- `sum(shift.candidate_share) ≈ 1.0`
- `sum(category.population_share) ≈ 1.0`
- `min_possible_marks <= median_marks < top_10_percent_marks < top_1_percent_marks < top_0_1_percent_marks <= total_max_marks`

## Step 2: Validate Config Against Schema

Run the config validator from the repository root:

```powershell
python -m ml_pipeline.config_loader configs/<exam_id>.json
```

Confirm validation exits with status `0` and zero invariant warnings.

## Step 3: Generate Synthetic Data & Train LightGBM Quantile Models

Run the config-driven training pipeline:

```powershell
python -m ml_pipeline.train_all --exam <exam_id>
```

Verify that `models/<exam_id>.joblib` is produced and prints non-negative pinball losses and valid quantile ordering (`P10 <= P50 <= P90`).

## Step 4: Refresh Backend Registry & Smoke-Test Prediction

If the FastAPI backend is running on `http://127.0.0.1:8000`, trigger hot-reload or verify the endpoints:

```powershell
# Inspect registered exam metadata
Invoke-RestMethod http://127.0.0.1:8000/api/exams/<exam_id>

# Or trigger training directly through the Admin API
Invoke-RestMethod -Method Post http://127.0.0.1:8000/api/admin/exams/<exam_id>/train
```

Confirm:
1. `GET /api/exams/<exam_id>` returns `model_ready: true`.
2. `POST /api/predict/<exam_id>` with median and top-1% sample scores returns `optimistic_rank <= expected_rank <= conservative_rank` and valid category rank bounds.
3. Open the Next.js frontend (`http://localhost:3000`) and confirm the new exam appears in the selector with dynamically rendered subject inputs—without touching any frontend or backend exam-specific code.
