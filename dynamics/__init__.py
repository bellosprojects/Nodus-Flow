"""
usage: dynamic.exe

IN:
{
    "expr": "...",
    "context": {...}
}

OUT:
expr...
"""

import sys, json
from parser import ParseError, Parser
from tokens import *
from pydantic import BaseModel
class Expr(BaseModel):
    expr: str = "null"
    context: dict[str, str | bool | int | float | None] = {}

def main() -> None:
    print("Nodus Flow Dynamics has benn initialized", flush=True)

    for line in sys.stdin:

        line = line.strip()

        if not line:
            continue

        nfd = json.loads(line)

        expr = Expr(expr=nfd.get("expr", "null"), context=nfd.get("context", {}))

        print(expr, flush=True)

if __name__ == "__main__":
    main()