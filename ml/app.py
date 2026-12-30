import os
import secrets
import pandas as pd
from fastapi import FastAPI, Header, Depends, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from .baseline import train

key=os.environ['ML_KEY']
if len(key)<32:
    raise RuntimeError('Configure ML_KEY')
app=FastAPI(title='SmartCare demonstration baselines',docs_url=None,redoc_url=None)
models={kind:train(kind) for kind in ['patient','equipment']}

def verify(x_ml_key: str=Header('')):
    if not secrets.compare_digest(x_ml_key,key):
        raise HTTPException(status_code=401,detail='Unauthorized')

class Features(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False)

class Patient(Features):
    age:int=Field(ge=0,le=120)
    hr:float=Field(gt=0,le=300)
    spo2:float=Field(gt=0,le=100)
    temp:float=Field(ge=20,le=50)
    rr:float=Field(gt=0,le=100)
    sys:float=Field(gt=0,le=350)
    dia:float=Field(gt=0,le=250)
    previousHr:float|None=None
    previousSpo2:float|None=None

class Equipment(Features):
    hours:float=Field(ge=0)
    ageDays:int=Field(ge=0)
    services:int=Field(ge=0)
    frequency:float=Field(ge=0)
    since:int|None=Field(default=None,ge=0)
    faults:int=Field(ge=0)

def predict(kind,record):
    model=models[kind]
    x=pd.DataFrame([record.model_dump()])[model.feature_names_in_]
    return dict(risk=str(model.predict(x)[0]),demo=True)

@app.get('/health')
def health():
    return {'ready':True,'demo':True}

@app.post('/patient', dependencies=[Depends(verify)])
def patient(x:Patient):
    if x.previousHr is None or x.previousSpo2 is None:
        return {'reason':'Insufficient data. Record another reading from the same source.'}
    if not (1<=x.age<=100 and 55<=x.hr<=150 and 85<=x.spo2<=100 and 35<=x.temp<=39
            and 10<=x.rr<=30 and 95<=x.sys<=175 and 55<=x.dia<=105 and x.sys>x.dia):
        return {'reason':'Outside the demonstration range. No reliable estimate available.'}
    return predict('patient',x)

@app.post('/equipment',dependencies=[Depends(verify)])
def equipment(x:Equipment):
    if not x.services or x.since is None:
        return {'reason':'Insufficient data. Record a completed service first.'}
    if x.ageDays>4000 or x.hours>18000 or x.faults>6 or x.since>600 or x.ageDays<90:
        return {'reason':'Outside demonstration range. Review service records.'}
    return predict('equipment',x)
