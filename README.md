# ExamRankPredictor

A declarative, config-driven competitive exam **Rank & College Prediction Platform** powered by **LightGBM Quantile Regression**, **Equipercentile Shift Normalization**, **Official JoSAA / CSAB / MCC / NIRF Cutoffs**, **FastAPI**, and **Next.js**.

**Live Website:** [https://examrankpredictor.in/](https://examrankpredictor.in/) · [College Predictor](https://examrankpredictor.in/college-predictor) · [All Exams Directory](https://examrankpredictor.in/exams) · [Contact](mailto:examrankpredictor@gmail.com)

## Architecture

- **`GEMINI.md` & `configs/schema.json`**: Single source of truth for exam blueprint JSON validation and invariants across agents, ML, backend, and frontend.
- **`.agent/workflows/add-exam.md` & `.agents/skills/add-exam/SKILL.md`**: Reusable `/add-exam` onboarding procedure.
- **`configs/`**: Declarative exam blueprints (`jee_main.json`, `neet_ug.json`).
- **`ml_pipeline/`**:
  - `config_loader.py` — Pydantic v2 + JSON Schema invariant validator
  - `data_generator.py` — Monotone-anchor synthetic score/rank generator
  - `shift_normalizer.py` — Equipercentile & z-score shift normalizer
  - `trainer.py` & `train_all.py` — Trains P10/P50/P90 LightGBM quantile models (`models/<exam_id>.joblib`)
  - `predictor.py` — Shared inference engine with rank monotonicity guarantees
- **`backend/`**: FastAPI server exposing `/api/exams`, `/api/predict/{exam_id}`, and `/api/admin/exams` CRUD + training endpoints.
- **`frontend/`**: Next.js App Router UI with dynamic blueprint-driven exam predictor (`/`) and Admin Exam Manager (`/admin`).

## Quickstart

### 1. Python ML Pipeline & FastAPI Backend (Python 3.11+)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r ml_pipeline/requirements.txt -r backend/requirements.txt

# Validate configs and train quantile LightGBM bundles into models/
python -m ml_pipeline.config_loader
python -m ml_pipeline.train_all

# Run tests and start API server
pytest backend/tests
uvicorn backend.app.main:app --reload --port 8000
```

### 2. Next.js Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` for the Dynamic Exam Predictor and `http://localhost:3000/admin` for the Admin Exam Manager.
