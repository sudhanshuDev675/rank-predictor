# Serialized Rank Models (`models/`)

Trained LightGBM quantile rank bundles (`<exam_id>.joblib`) are stored in this directory.

Generate all models after installing Python dependencies:

```powershell
pip install -r ml_pipeline/requirements.txt
python -m ml_pipeline.train_all
```

Or train a single exam:

```powershell
python -m ml_pipeline.train_all --exam jee_main
```
