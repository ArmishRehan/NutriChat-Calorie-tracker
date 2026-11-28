import { useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { useAppTheme } from '@/theme/useAppTheme';

/**
 * Small single-series charts drawn with react-native-svg. Kept deliberately plain:
 * thin marks, recessive grid, one reference line, tap to inspect (the caller shows the
 * selected values as text, which doubles as the accessible readout).
 */

const PAD = { top: 12, right: 8, bottom: 22, left: 36 };

/** "Nice" axis maximum: 1, 2 or 5 × a power of ten above the data. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function useWidth(): [number, (w: number) => void] {
  const [w, setW] = useState(0);
  return [w, setW];
}

interface AxisProps {
  width: number;
  height: number;
  ticks: { value: number; y: number; label: string }[];
  xLabels: { x: number; label: string }[];
}

function Axes({ width, height, ticks, xLabels }: AxisProps) {
  const { colors } = useAppTheme();
  return (
    <>
      {ticks.map((t) => (
        <Line
          key={`g${t.value}`}
          x1={PAD.left}
          x2={width - PAD.right}
          y1={t.y}
          y2={t.y}
          stroke={colors.border}
          strokeWidth={1}
        />
      ))}
      {ticks.map((t) => (
        <SvgText
          key={`t${t.value}`}
          x={PAD.left - 6}
          y={t.y + 4}
          fontSize={11}
          fill={colors.textSecondary}
          textAnchor="end">
          {t.label}
        </SvgText>
      ))}
      {xLabels.map((l) => (
        <SvgText
          key={`x${l.x}`}
          x={l.x}
          y={height - 6}
          fontSize={11}
          fill={colors.textSecondary}
          textAnchor="middle">
          {l.label}
        </SvgText>
      ))}
    </>
  );
}

const shortDate = (d: string) => {
  const [, m, day] = d.split('-');
  return `${Number(day)}/${Number(m)}`;
};

/** Up to 4 evenly spaced labels: first, …, last. */
function pickLabels<T>(items: T[], max = 4): number[] {
  if (items.length <= max) return items.map((_, i) => i);
  const step = (items.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => Math.round(i * step));
}

export interface BarDatum {
  date: string;
  value: number;
  /** Reference value for this day (e.g. goal + exercise), drawn as a dashed line. */
  ref?: number;
}

export function BarChart({
  data,
  height = 180,
  selected,
  onSelect,
  color,
}: {
  data: BarDatum[];
  height?: number;
  selected: number | null;
  onSelect: (i: number | null) => void;
  color: string;
}) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useWidth();
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = height - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.value, d.ref ?? 0)), 1));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const slot = plotW / Math.max(data.length, 1);
  const gap = data.length > 40 ? 1 : 2;
  const barW = Math.max(slot - gap, 1);
  const r = Math.min(4, barW / 2);

  const ticks = [0, max / 2, max].map((v) => ({ value: v, y: y(v), label: String(Math.round(v)) }));
  const xLabels = pickLabels(data).map((i) => ({
    x: PAD.left + slot * i + slot / 2,
    label: shortDate(data[i]!.date),
  }));

  // Goal as a dashed step line across each day's slot.
  const refPath = data
    .map((d, i) =>
      d.ref && d.ref > 0 ? `M${PAD.left + slot * i} ${y(d.ref)} H${PAD.left + slot * (i + 1)}` : '',
    )
    .join(' ');

  const onPress = (e: GestureResponderEvent) => {
    const i = Math.floor((e.nativeEvent.locationX - PAD.left) / slot);
    onSelect(i >= 0 && i < data.length ? (i === selected ? null : i) : null);
  };

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 ? (
        <Pressable onPress={onPress} accessibilityRole="adjustable" style={StyleSheet.absoluteFill}>
          <Svg width={width} height={height}>
            <Axes width={width} height={height} ticks={ticks} xLabels={xLabels} />
            {data.map((d, i) => {
              if (d.value <= 0) return null;
              const x = PAD.left + slot * i + gap / 2;
              const top = y(d.value);
              const h = PAD.top + plotH - top;
              // Rounded top, square base (the bar is anchored to the baseline).
              const path =
                h > r
                  ? `M${x} ${top + h} V${top + r} Q${x} ${top} ${x + r} ${top} H${x + barW - r} Q${x + barW} ${top} ${x + barW} ${top + r} V${top + h} Z`
                  : `M${x} ${top + h} V${top} H${x + barW} V${top + h} Z`;
              return (
                <Path
                  key={d.date}
                  d={path}
                  fill={color}
                  opacity={selected === null || selected === i ? 1 : 0.35}
                />
              );
            })}
            {refPath ? (
              <Path d={refPath} stroke={colors.text} strokeWidth={1.5} strokeDasharray="4 3" />
            ) : null}
            {selected !== null && data[selected] ? (
              <Rect
                x={PAD.left + slot * selected}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill={colors.text}
                opacity={0.06}
              />
            ) : null}
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}

export interface LinePoint {
  date: string;
  value: number;
}

/**
 * Weigh-ins as dots and a smoothed trend as a 2px line, positioned by date so gaps between
 * weigh-ins show as real time. Optional dashed target line.
 */
export function WeightChart({
  points,
  trend,
  dates,
  target,
  height = 180,
  selected,
  onSelect,
}: {
  points: LinePoint[];
  trend: LinePoint[];
  /** Every date in the range (x axis). */
  dates: string[];
  target?: number | null;
  height?: number;
  selected: number | null;
  onSelect: (i: number | null) => void;
}) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useWidth();
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = height - PAD.top - PAD.bottom;
  const values = [...points.map((p) => p.value), ...(target ? [target] : [])];
  const lo = Math.floor(Math.min(...values) - 1);
  const hi = Math.ceil(Math.max(...values) + 1);
  const span = Math.max(hi - lo, 1);
  const idx = new Map(dates.map((d, i) => [d, i]));
  const x = (date: string) =>
    PAD.left + ((idx.get(date) ?? 0) / Math.max(dates.length - 1, 1)) * plotW;
  const y = (v: number) => PAD.top + plotH - ((v - lo) / span) * plotH;

  const ticks = [lo, (lo + hi) / 2, hi].map((v) => ({
    value: v,
    y: y(v),
    label: (Math.round(v * 10) / 10).toString(),
  }));
  const xLabels = pickLabels(dates).map((i) => ({ x: x(dates[i]!), label: shortDate(dates[i]!) }));

  const onPress = (e: GestureResponderEvent) => {
    const px = e.nativeEvent.locationX;
    let best: number | null = null;
    let bestD = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(x(p.date) - px);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    onSelect(best !== null && bestD < 40 ? (best === selected ? null : best) : null);
  };

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && points.length > 0 ? (
        <Pressable onPress={onPress} accessibilityRole="adjustable" style={StyleSheet.absoluteFill}>
          <Svg width={width} height={height}>
            <Axes width={width} height={height} ticks={ticks} xLabels={xLabels} />
            {target ? (
              <Line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(target)}
                y2={y(target)}
                stroke={colors.textSecondary}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            ) : null}
            {trend.length > 1 ? (
              <Polyline
                points={trend.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')}
                fill="none"
                stroke={colors.accent}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            ) : null}
            {points.map((p, i) => (
              <Circle
                key={p.date}
                cx={x(p.date)}
                cy={y(p.value)}
                r={selected === i ? 6 : 4}
                fill={colors.surface}
                stroke={colors.accent}
                strokeWidth={2}
              />
            ))}
            {selected !== null && points[selected] ? (
              <Line
                x1={x(points[selected].date)}
                x2={x(points[selected].date)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                stroke={colors.textSecondary}
                strokeWidth={1}
              />
            ) : null}
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}
