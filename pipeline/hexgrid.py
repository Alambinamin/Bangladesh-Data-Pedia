"""Pointy-top odd-r hex grid in equal-area km (mirrors web/js/hex.js)."""
import math

SQRT3 = math.sqrt(3.0)

NEIGHBOURS = [
    [(1, 0), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1)],  # even rows
    [(1, 0), (1, 1), (0, 1), (-1, 0), (0, -1), (1, -1)],    # odd rows
]


class HexGrid:
    def __init__(self, radius: float, cols: int, rows: int):
        self.R = float(radius)
        self.cols = int(cols)
        self.rows = int(rows)
        self.W = SQRT3 * self.R
        self.H = 1.5 * self.R
        self.size = self.cols * self.rows

    def cx(self, i: int) -> float:
        r = i // self.cols
        c = i % self.cols
        return self.W * (c + 0.5 * (r & 1))

    def cy(self, i: int) -> float:
        return self.H * (i // self.cols)

    def neighbour(self, i: int, d: int) -> int:
        c = i % self.cols
        r = i // self.cols
        dc, dr = NEIGHBOURS[r & 1][d]
        nc, nr = c + dc, r + dr
        if nc < 0 or nr < 0 or nc >= self.cols or nr >= self.rows:
            return -1
        return nr * self.cols + nc

    def cell_at(self, x: float, y: float) -> int:
        q = ((SQRT3 / 3.0) * x - y / 3.0) / self.R
        r = ((2.0 / 3.0) * y) / self.R
        rx, rz = round(q), round(r)
        ry = round(-q - r)
        dx, dy, dz = abs(rx - q), abs(ry - (-q - r)), abs(rz - r)
        if dx > dy and dx > dz:
            rx = -ry - rz
        elif dy <= dz:
            rz = -rx - ry
        row = int(rz)
        col = int(rx + ((row - (row & 1)) >> 1))
        if col < 0 or row < 0 or col >= self.cols or row >= self.rows:
            return -1
        return row * self.cols + col
