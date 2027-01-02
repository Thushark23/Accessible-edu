"""Run from backend with python -m training.assist path/to/skill_builder.csv."""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.model_selection import GroupShuffleSplit

from app.ml import DEFAULT, update


def sequences(frame):
    # Each batch contains the nth response in every student-skill sequence
    # still active at n. Longest sequences first so the state array only shrinks.
    groups = frame.groupby(["user_id", "skill_id"])
    rows = frame.assign(step=groups.cumcount(), length=groups.correct.transform("size"))
    rows = rows.sort_values(["step", "length", "user_id", "skill_id"],
                            ascending=[True, False, True, True])
    return [g.correct.to_numpy(dtype=bool) for _, g in rows.groupby("step")]


def scores(k, batches):
    p = np.full(len(batches[0]), k[0])
    loss = brier = hits = total = 0
    for y in batches:
        p = p[:len(y)]
        pred, yes = update(p, True, k)
        _, no = update(p, False, k)
        p = np.where(y, yes, no)
        loss -= np.log(np.where(y, pred, 1-pred)).sum()
        brier += np.square(pred-y).sum()
        hits += np.count_nonzero((pred >= 0.5) == y)
        total += len(y)
    return dict(log_loss=float(loss/total), brier=float(brier/total), accuracy=hits/total)


def train(source):
    df = pd.read_csv(source, encoding="latin1", compression=None,
                     usecols=["user_id", "skill_id", "order_id", "correct"],
                     dtype={"skill_id": "string"})
    original = len(df)
    df = df.dropna().query("correct in [0, 1]").sort_values("order_id")
    # A combined skill tag represents one observation, never duplicate the answer.
    df = df.drop_duplicates(["user_id", "order_id"])
    a, b = next(GroupShuffleSplit(test_size=.2, random_state=7, n_splits=1)
                .split(df, groups=df.user_id))
    train, test = df.iloc[a], df.iloc[b]
    assert set(train.user_id).isdisjoint(test.user_id)
    batches = sequences(train)
    result = minimize(lambda k: scores(k, batches)["log_loss"], DEFAULT,
                      bounds=[(.01,.95),(.01,.6),(.01,.45),(.01,.45)])
    if not result.success:
        raise ValueError(result.message)
    held = sequences(test)
    report = dict(source="ASSISTments 2009-10 corrected skill-builder",
                  sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                  original_rows=original, train_rows=len(a), test_rows=len(b),
                  train_students=train.user_id.nunique(), test_students=test.user_id.nunique(),
                  seed=7, baseline=scores(DEFAULT, held), fitted=scores(result.x, held),
                  parameters=result.x.tolist())
    print(report)
    Path("training/mastery_metrics.json").write_text(json.dumps(report, indent=2))
    if all(report["fitted"][k] < report["baseline"][k] for k in ("log_loss", "brier")):
        Path("app/mastery_defaults.json").write_text(json.dumps(result.x.tolist()))


if __name__ == "__main__":
    train(Path(sys.argv[1]))
