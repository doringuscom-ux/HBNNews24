'use client';
import { useMemo, useState } from 'react';

const RED = '#a61c1c';
const INK = '#141414';

const SUDOKU_PUZZLES = [
    '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
    '000260701680070090190004500820100040004602900050003028009300074040050036703018000',
    '100489006730000040000001295007120600500703008006095700914600000020000037800512004',
];

const pickPuzzle = (n) => SUDOKU_PUZZLES[((n % SUDOKU_PUZZLES.length) + SUDOKU_PUZZLES.length) % SUDOKU_PUZZLES.length];

const parse = (puzzle) => Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => (puzzle[r * 9 + c] === '0' ? null : Number(puzzle[r * 9 + c]))));

function canPlace(grid, r, c, n) {
    for (let i = 0; i < 9; i++) {
        if (grid[r][i] === n || grid[i][c] === n) return false;
        if (grid[3 * Math.floor(r / 3) + Math.floor(i / 3)][3 * Math.floor(c / 3) + (i % 3)] === n) return false;
    }
    return true;
}

function solve(grid) {
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            if (grid[r][c] !== null) continue;
            for (let n = 1; n <= 9; n++) {
                if (canPlace(grid, r, c, n)) {
                    grid[r][c] = n;
                    if (solve(grid)) return true;
                    grid[r][c] = null;
                }
            }
            return false;
        }
    }
    return true;
}

// Daily sudoku box for the last page. Same puzzle for everyone on a given day.
export default function NewspaperGame({ seed = 0, interactive = true }) {
    const [offset, setOffset] = useState(0);
    const puzzle = pickPuzzle(seed + offset);
    const yesterday = useMemo(() => {
        const grid = parse(pickPuzzle(seed - 1));
        solve(grid);
        return grid;
    }, [seed]);
    const initial = useMemo(() => parse(puzzle), [puzzle]);
    const solution = useMemo(() => {
        const grid = parse(puzzle);
        solve(grid);
        return grid;
    }, [puzzle]);
    const [entries, setEntries] = useState({});
    const [selected, setSelected] = useState(null);

    const value = (r, c) => initial[r][c] ?? entries[`${puzzle}:${r}-${c}`] ?? null;
    const won = interactive && initial.every((row, r) => row.every((_, c) => value(r, c) === solution[r][c]));

    const place = (n) => {
        if (!selected) return;
        setEntries((prev) => ({ ...prev, [`${puzzle}:${selected.r}-${selected.c}`]: n }));
    };

    const stop = (e) => e.stopPropagation();

    return (
        <div onClick={stop} style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
            <div style={{ alignSelf: 'stretch', borderBottom: `2px solid ${INK}`, marginBottom: 10, paddingBottom: 3 }}>
                <span style={{ background: RED, color: '#fff', fontSize: 15, fontWeight: 900, padding: '2px 10px' }}>
                    {won ? 'बधाई हो! हल हो गया 🎉' : 'आज का सुडोकू'}
                </span>
            </div>
            <p style={{ fontSize: 12.5, lineHeight: 1.45, margin: '0 0 10px', color: '#333', textAlign: 'justify' }}>
                हर पंक्ति, हर कॉलम और हर 3×3 खाने में 1 से 9 तक के अंक केवल एक बार आने चाहिए।
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)', width: 333, height: 333, border: `2.5px solid ${INK}`, background: '#fff' }}>
                {initial.map((row, r) => row.map((given, c) => {
                    const v = value(r, c);
                    const isSel = selected?.r === r && selected?.c === c;
                    const wrong = interactive && !given && v !== null && v !== solution[r][c];
                    return (
                        <div
                            key={`${r}-${c}`}
                            onClick={interactive && !given ? () => setSelected({ r, c }) : undefined}
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 19, fontWeight: given ? 800 : 700,
                                color: given ? INK : wrong ? '#b91c1c' : '#166534',
                                background: isSel ? '#fde68a' : given ? '#f3efe6' : '#fff',
                                borderRight: c === 8 ? 'none' : `${c % 3 === 2 ? 2 : 1}px solid ${c % 3 === 2 ? INK : '#9ca3af'}`,
                                borderBottom: r === 8 ? 'none' : `${r % 3 === 2 ? 2 : 1}px solid ${r % 3 === 2 ? INK : '#9ca3af'}`,
                                cursor: interactive && !given ? 'pointer' : 'default',
                            }}
                        >
                            {v || ''}
                        </div>
                    );
                }))}
            </div>
            {interactive ? (
                <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginTop: 12, width: 333 }}>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, null].map((n) => (
                            <button
                                key={n ?? 'x'}
                                type="button"
                                onClick={() => place(n)}
                                style={{ padding: '6px 0', fontSize: 15, fontWeight: 800, border: `1px solid ${n ? '#9ca3af' : '#fca5a5'}`, background: n ? '#fff' : '#fee2e2', color: n ? INK : '#991b1b', cursor: 'pointer' }}
                            >
                                {n ?? 'मिटाएं'}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => { setOffset((o) => o + 1); setSelected(null); }}
                        style={{ marginTop: 10, fontSize: 12, fontWeight: 700, color: '#555', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}
                    >
                        नया खेल
                    </button>
                </>
            ) : (
                <p style={{ fontSize: 12.5, fontWeight: 700, marginTop: 12, color: '#444' }}>ऑनलाइन खेलें: hbnnews24.com/epaper</p>
            )}
            </div>
            <div style={{ alignSelf: 'stretch', borderTop: `2px solid ${INK}`, paddingTop: 6, display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: RED, lineHeight: 1.3, flex: 1 }}>कल के सुडोकू<br />का हल</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 17px)', gridAutoRows: '17px', border: `1.5px solid ${INK}`, background: '#fff' }}>
                    {yesterday.map((row, r) => row.map((v, c) => (
                        <div
                            key={`${r}-${c}`}
                            style={{
                                fontSize: 10.5, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', color: INK,
                                borderRight: c === 8 ? 'none' : `${c % 3 === 2 ? 1.5 : 0.5}px solid ${c % 3 === 2 ? INK : '#aaa'}`,
                                borderBottom: r === 8 ? 'none' : `${r % 3 === 2 ? 1.5 : 0.5}px solid ${r % 3 === 2 ? INK : '#aaa'}`,
                            }}
                        >
                            {v}
                        </div>
                    )))}
                </div>
            </div>
        </div>
    );
}
