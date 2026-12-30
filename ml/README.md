# Synthetic baseline model card

This is a reproducible ML engineering exercise. No patient data, hospital logs, device streams or external training files are used. The training data are generated in memory at FastAPI startup. Run python -m ml.baseline from the project root for the held-out classification reports. To inspect the exact rows, import generate from ml.baseline and call generate("patient") or generate("equipment"). Each returns a pandas DataFrame and a label array.

## Training and validation

Each generator uses NumPy seed 829 and creates 6,000 synthetic examples. An 80/20 stratified split (seed 37) holds out 1,200 examples per task. A balanced scikit-learn random forest (80 trees, maximum depth 10, seed 71) is fitted only to each training split. The service uses the same training function. The accompanying validation.txt was generated with this command. Scores measure how well a model reproduces synthetic rules on the same simulated distribution. They cannot establish clinical performance, predict actual device failures or justify care decisions.

### Patient exercise

Features are age in years, heart rate, oxygen saturation, temperature in Celsius, respiratory rate, systolic and diastolic pressure, and the preceding heart rate and oxygen saturation. The generator creates correlated variations using a shared random level. Its invented point rule counts elevated measurements, lower saturation, changes since the prior example and an age flag. Fewer than two points maps to Normal, two or three to Low Risk, and four or more to High Risk. The code contains the exact constants. This narrow generator emphasizes increasing values and cannot represent every abnormal pattern.

The REST request uses the current reading and the most recent previous observation of the **same source** since admission. A missing previous observation or a value outside the implemented demonstration checks yields a reason with no class. The dashboard reflects the latest prediction outcome, including simulated readings; a missing estimate clears the current risk label. Alert thresholds are a separate configurable rule system. Changing a threshold does not retrain a classifier or relabel old readings.

### Equipment exercise

Features are cumulative hours, age in days, count of logged maintenance events, annualized event frequency, days since service and reported fault count. A synthetic weighted sum increases with age, hours, faults and elapsed time, with a discount for service frequency and count. Two cut points assign Low, Medium and High Maintenance Risk. These are estimates, separate from actual fault totals. No estimate is returned without a service record and date, or when the implemented range checks fail. A forecast is generated on asset changes, maintenance entry or explicit refresh.

### Runtime boundaries

Only numeric features pass to the local FastAPI service through POST /patient or /equipment. The Express adapter uses an X-ML-Key header and a timeout. No names, phone numbers, record IDs or free text are required by this service. A timeout does not create a substitute classification. The optional /health readiness route returns no personal information.
