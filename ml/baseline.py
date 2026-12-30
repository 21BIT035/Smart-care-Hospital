"""Reproducible teaching examples. Targets are arbitrary simulation rules."""
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

def generate(kind, size=6000):
    rng = np.random.default_rng(829)
    def draw(a, b):
        return rng.integers(a, b + 1, size)
    if kind == 'patient':
        level = draw(0, 5)
        x = pd.DataFrame(dict(age=draw(1, 100), hr=draw(63, 95)+level*9,
                              spo2=draw(96, 100)-level*2,
                              temp=draw(360, 373)/10+level*.27,
                              rr=draw(12, 18)+level*2, sys=draw(100, 139)+level*6,
                              dia=draw(60, 84)+level*3,
                              previousHr=draw(58, 100), previousSpo2=draw(93, 100)))
        flags = [x.hr>112, x.spo2<93, x.temp>38, x.rr>22, x.sys>155, x.dia>96,
                 x.previousSpo2-x.spo2>5, x.hr-x.previousHr>35, x.age>75]
        y = np.select([sum(a.astype(int) for a in flags)>=4,
                       sum(a.astype(int) for a in flags)>=2],
                      ['High Risk','Low Risk'], default='Normal')
    else:
        age = draw(90, 4000)
        services = draw(1, 12)
        x = pd.DataFrame(dict(hours=draw(0, 18000), ageDays=age, services=services,
                              frequency=365*services/age,
                              since=(rng.random(size)*np.minimum(age, 600)).astype(int),
                              faults=draw(0, 6)))
        points = (x.hours/6000 + x.ageDays/1800 + x.faults*.85 + x.since/160
                  - np.minimum(x.frequency, 4)*.45 - x.services*.04)
        y = np.select([points>=7,points>=4],['High Maintenance Risk','Medium Maintenance Risk'],
                      default='Low Maintenance Risk')
    return x, y

def train(kind, report=False):
    x,y = generate(kind)
    a,b,c,d = train_test_split(x,y,test_size=.2,random_state=37,stratify=y)
    model = RandomForestClassifier(n_estimators=80,max_depth=10,random_state=71,
                                   class_weight="balanced").fit(a,c)
    if report:
        print(kind, "synthetic rule reproduction only")
        print(classification_report(d, model.predict(b),digits=4))
    return model

if __name__ == '__main__':
    for kind in ['patient','equipment']:
        train(kind,True)
