from tokens import Token
from typing import Any

class ParseError(Exception):

    def __init__(self, msg: str) -> None:
        self.msg = msg

class Parser:
    pass