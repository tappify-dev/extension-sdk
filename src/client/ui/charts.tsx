import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';

/**
 * The color a series is drawn in: Tappify's lime, Tappify's dark green, a
 * quiet grey for a comparison, or the extension's accent.
 */
export type ChartTone = 'lime' | 'ink' | 'muted' | 'accent';

/** One named run of values in a chart. */
export interface ChartSeries {
  /** Draws a line series dashed, for a comparison such as the previous period. */
  dashed?: boolean;
  name: string;
  tone?: ChartTone;
  /** One value per category, in order. */
  values: readonly number[];
}

const LINE_TONES: readonly ChartTone[] = ['ink', 'muted', 'accent'];
const BAR_TONES: readonly ChartTone[] = ['lime', 'ink', 'muted'];
const NICE_STEPS = [1, 2, 2.5, 5, 10];
const SCALE_STEPS = [4, 3, 2, 1, 0];
const DAY_MS = 86_400_000;
const UNMEASURED_WIDTH = 600;

type Tones = readonly ChartTone[];

function toneOf(series: ChartSeries, index: number, tones: Tones): ChartTone {
  return series.tone ?? tones[index % tones.length] ?? 'ink';
}

/**
 * The top of a scale drawn in four equal steps. Whole-number data gets
 * whole-number steps, so a count never reads 0.5. Zero when nothing is above
 * zero.
 */
function ceiling(series: readonly ChartSeries[]): number {
  const values = series.flatMap(entry => entry.values);
  const peak = Math.max(0, ...values);
  if (peak <= 0) return 0;
  const whole = values.every(Number.isInteger);
  const quarter = peak / 4;
  const magnitude = 10 ** Math.floor(Math.log10(quarter));
  const step = NICE_STEPS.map(candidate => candidate * magnitude).find(
    candidate =>
      candidate >= quarter && (!whole || Number.isInteger(candidate)),
  );
  return (step ?? 10 * magnitude) * 4;
}

/**
 * Picks which dates get a label under a chart, so the labels never touch:
 * every day up to 10 days, each Monday up to 8 weeks, and the 1st of each
 * month beyond that. Pass the result as a chart's `ticks`.
 *
 * @example
 * ```tsx
 * import { BarChart, dateTicks } from '@tappify/extension-sdk/ui';
 *
 * function Installs({ days }: { days: { at: string; value: number }[] }) {
 *   return (
 *     <BarChart
 *       label="Installs by day"
 *       categories={days.map(day => day.at)}
 *       ticks={dateTicks(days.map(day => day.at))}
 *       series={[{ name: 'Installs', values: days.map(day => day.value) }]}
 *     />
 *   );
 * }
 * ```
 */
export function dateTicks(dates: readonly (string | Date)[]): number[] {
  const days = dates.map(date => new Date(date));
  const first = days[0];
  const last = days[days.length - 1];
  if (first === undefined || last === undefined) return [];
  const span = Math.round((last.getTime() - first.getTime()) / DAY_MS);
  const labelled = (day: Date) => {
    if (span <= 10) return true;
    return span <= 56 ? day.getUTCDay() === 1 : day.getUTCDate() === 1;
  };
  return days.flatMap((day, position) => (labelled(day) ? [position] : []));
}

/** Every nth position, with n set so labels of this length fit the axis. */
function useFittedTicks(categories: readonly string[]) {
  const axis = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(UNMEASURED_WIDTH);

  useEffect(() => {
    const element = axis.current;
    if (element === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined && entry.contentRect.width > 0) {
        setWidth(entry.contentRect.width);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const longest = Math.max(1, ...categories.map(category => category.length));
  const fit = Math.max(1, Math.floor(width / (longest * 7 + 24)));
  const every = Math.ceil(categories.length / fit);
  const fitted = categories.flatMap((_, position) =>
    position % every === 0 ? [position] : [],
  );
  return { axis, fitted };
}

function compact(value: number): string {
  return new Intl.NumberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function Legend({
  series,
  tones,
}: {
  series: readonly ChartSeries[];
  tones: Tones;
}) {
  return (
    <ul className="tap-chart__legend" data-slot="chart-legend">
      {series.map((entry, index) => (
        <li className="tap-chart__legend-item" key={entry.name}>
          <span
            aria-hidden="true"
            className="tap-chart__swatch"
            data-dashed={entry.dashed ? '' : undefined}
            data-tone={toneOf(entry, index, tones)}
          />
          {entry.name}
        </li>
      ))}
    </ul>
  );
}

function DataTable({
  categories,
  formatValue,
  label,
  series,
}: {
  categories: readonly string[];
  formatValue: (value: number) => string;
  label: string;
  series: readonly ChartSeries[];
}) {
  return (
    <table className="tap-chart__data">
      <caption>{label}</caption>
      <thead>
        <tr>
          <td />
          {series.map(entry => (
            <th key={entry.name} scope="col">
              {entry.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {categories.map((category, position) => (
          <tr key={category}>
            <th scope="row">{category}</th>
            {series.map(entry => (
              <td key={entry.name}>
                {entry.values[position] === undefined
                  ? ''
                  : formatValue(entry.values[position])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface FrameProps {
  categories: readonly string[];
  /** Draws the series; `active` is the hovered category, if any. */
  children: (active: number | null) => ReactNode;
  className?: string;
  formatValue: (value: number) => string;
  /** Marks the hovered category with a line down the plot. */
  guide: boolean;
  height: number;
  label: string;
  /** Where along the plot, from 0 to 1, category `position` sits. */
  place: (position: number) => number;
  /** Marks each solid series' value at the hovered category. */
  points: boolean;
  series: readonly ChartSeries[];
  slot: string;
  ticks: readonly number[] | undefined;
  tones: Tones;
  /** The top of the scale; zero when no value is above zero. */
  top: number;
}

function edgeOf(ratio: number): 'start' | 'end' | undefined {
  if (ratio < 0.04) return 'start';
  return ratio > 0.96 ? 'end' : undefined;
}

function Frame({
  categories,
  children,
  className,
  formatValue,
  guide,
  height,
  label,
  place,
  points,
  series,
  slot,
  ticks,
  tones,
  top,
}: FrameProps) {
  const [active, setActive] = useState<number | null>(null);
  const { axis, fitted } = useFittedTicks(categories);
  const count = categories.length;
  const labelled = (
    ticks === undefined || ticks.length === 0 ? fitted : ticks
  ).filter(position => categories[position] !== undefined);

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || count === 0) return;
    const ratio = Math.min(
      Math.max((event.clientX - box.left) / box.width, 0),
      1,
    );
    let nearest = 0;
    for (let position = 1; position < count; position += 1) {
      if (
        Math.abs(place(position) - ratio) < Math.abs(place(nearest) - ratio)
      ) {
        nearest = position;
      }
    }
    setActive(nearest);
  };

  return (
    <div className={cn('tap-ui-chart', className)} data-slot={slot}>
      <div className="tap-chart__body">
        <div aria-hidden="true" className="tap-chart__scale" style={{ height }}>
          {SCALE_STEPS.map(step => (
            <span key={step}>
              {top === 0 && step > 0 ? '' : formatValue((top * step) / 4)}
            </span>
          ))}
        </div>
        <div className="tap-chart__main">
          <div
            aria-label={label}
            className="tap-chart__plot"
            data-slot="chart-plot"
            onPointerLeave={() => setActive(null)}
            onPointerMove={onMove}
            role="img"
            style={{ height }}
          >
            {children(active)}
            {active === null ? null : (
              <>
                {guide ? (
                  <span
                    className="tap-chart__cursor"
                    style={{ left: `${place(active) * 100}%` }}
                  />
                ) : null}
                {points && top > 0
                  ? series.map((entry, index) =>
                      entry.dashed ||
                      entry.values[active] === undefined ? null : (
                        <span
                          className="tap-chart__point"
                          data-tone={toneOf(entry, index, tones)}
                          key={entry.name}
                          style={{
                            left: `${place(active) * 100}%`,
                            top: `${100 - (entry.values[active] / top) * 100}%`,
                          }}
                        />
                      ),
                    )
                  : null}
                <div
                  className="tap-chart__tooltip"
                  data-side={place(active) > 0.5 ? 'start' : 'end'}
                  data-slot="chart-tooltip"
                  style={{ left: `${place(active) * 100}%` }}
                >
                  <div className="tap-chart__tooltip-title">
                    {categories[active]}
                  </div>
                  {series.map((entry, index) => (
                    <div className="tap-chart__tooltip-row" key={entry.name}>
                      <span
                        className="tap-chart__swatch"
                        data-dashed={entry.dashed ? '' : undefined}
                        data-tone={toneOf(entry, index, tones)}
                      />
                      <span>{entry.name}</span>
                      <strong>
                        {entry.values[active] === undefined
                          ? ''
                          : formatValue(entry.values[active])}
                      </strong>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <div aria-hidden="true" className="tap-chart__axis" ref={axis}>
            {labelled.map(position => {
              const edge = edgeOf(place(position));
              return (
                <span
                  data-edge={edge}
                  key={position}
                  style={
                    edge === undefined
                      ? { left: `${place(position) * 100}%` }
                      : undefined
                  }
                >
                  {categories[position]}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      {series.length > 1 ? <Legend series={series} tones={tones} /> : null}
      <DataTable
        categories={categories}
        formatValue={formatValue}
        label={label}
        series={series}
      />
    </div>
  );
}

/** Props shared by {@link LineChart} and {@link BarChart}. */
export interface ChartProps {
  /** The label of each point along the bottom, in order. */
  categories: readonly string[];
  className?: string;
  /** Formats a value on the scale and in the hover details. */
  formatValue?: (value: number) => string;
  /** Height of the plot in pixels. */
  height?: number;
  /** Describes the chart for assistive technology. */
  label: string;
  /** Each series has one value per category. */
  series: readonly ChartSeries[];
  /**
   * Positions of the categories to label under the plot. Defaults to as many
   * as fit, evenly spaced. For dates, pass {@link dateTicks}.
   */
  ticks?: readonly number[];
}

/** Props for a line chart. */
export type LineChartProps = ChartProps;

/**
 * Draws one line per series on a scale from zero, with the values of a point
 * shown on hover.
 *
 * @example
 * ```tsx
 * import { LineChart } from '@tappify/extension-sdk/ui';
 *
 * function ActiveUsers() {
 *   return (
 *     <LineChart
 *       label="Daily active users"
 *       categories={['Nov 13', 'Nov 14', 'Nov 15', 'Nov 16']}
 *       series={[
 *         { name: 'This period', values: [4200, 4500, 4000, 5000] },
 *         {
 *           name: 'Previous period',
 *           values: [3800, 4000, 3900, 4300],
 *           tone: 'muted',
 *           dashed: true,
 *         },
 *       ]}
 *     />
 *   );
 * }
 * ```
 */
export function LineChart({
  categories,
  className,
  formatValue = compact,
  height = 200,
  label,
  series,
  ticks,
}: LineChartProps) {
  const top = ceiling(series);
  const last = Math.max(categories.length - 1, 1);
  return (
    <Frame
      categories={categories}
      className={className}
      formatValue={formatValue}
      guide
      height={height}
      label={label}
      place={position => position / last}
      points
      series={series}
      slot="line-chart"
      ticks={ticks}
      tones={LINE_TONES}
      top={top}
    >
      {() => (
        <svg
          aria-hidden="true"
          className="tap-chart__lines"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
        >
          {series.map((entry, index) => (
            <polyline
              className="tap-chart__line"
              data-dashed={entry.dashed ? '' : undefined}
              data-tone={toneOf(entry, index, LINE_TONES)}
              key={entry.name}
              points={entry.values
                .map(
                  (value, position) =>
                    `${(position / last) * 100},${100 - (value / (top || 1)) * 100}`,
                )
                .join(' ')}
            />
          ))}
        </svg>
      )}
    </Frame>
  );
}

/** Props for a grouped bar chart. */
export type BarChartProps = ChartProps;

/**
 * Draws one group of bars per category on a scale from zero, with the values
 * of a group shown on hover.
 *
 * @example
 * ```tsx
 * import { BarChart } from '@tappify/extension-sdk/ui';
 *
 * function Trials() {
 *   return (
 *     <BarChart
 *       label="New trials and conversions by week"
 *       categories={['Oct 27', 'Nov 3', 'Nov 10']}
 *       series={[
 *         { name: 'New trials', values: [70, 78, 74] },
 *         { name: 'Converted to paid', values: [26, 29, 27] },
 *       ]}
 *     />
 *   );
 * }
 * ```
 */
export function BarChart({
  categories,
  className,
  formatValue = compact,
  height = 200,
  label,
  series,
  ticks,
}: BarChartProps) {
  const top = ceiling(series);
  const count = Math.max(categories.length, 1);
  const single = series.length === 1;
  return (
    <Frame
      categories={categories}
      className={className}
      formatValue={formatValue}
      guide={!single}
      height={height}
      label={label}
      place={position => (position + 0.5) / count}
      points={false}
      series={series}
      slot="bar-chart"
      ticks={ticks}
      tones={BAR_TONES}
      top={top}
    >
      {active => (
        <div className="tap-chart__groups">
          {categories.map((category, position) => (
            <div
              className="tap-chart__group"
              data-active={single && active === position ? '' : undefined}
              key={category}
            >
              {series.map((entry, index) => {
                const value = entry.values[position] ?? 0;
                return (
                  <span
                    className="tap-chart__bar"
                    data-filled={value > 0 ? '' : undefined}
                    data-tone={toneOf(entry, index, BAR_TONES)}
                    key={entry.name}
                    style={{ height: `${(value / (top || 1)) * 100}%` }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
    </Frame>
  );
}

/** One stage of a {@link Funnel}. */
export interface FunnelStep {
  label: string;
  value: number;
}

/** Props for a funnel. */
export interface FunnelProps {
  className?: string;
  /** Formats a step's value. Defaults to the reader's locale number format. */
  formatValue?: (value: number) => string;
  /** The stages in order; each bar is sized against the first. */
  steps: readonly FunnelStep[];
}

/**
 * Shows how many reach each stage, as a share of the first.
 *
 * @example
 * ```tsx
 * import { Funnel } from '@tappify/extension-sdk/ui';
 *
 * function Onboarding() {
 *   return (
 *     <Funnel
 *       steps={[
 *         { label: 'Opened the app', value: 12480 },
 *         { label: 'Finished onboarding', value: 8112 },
 *       ]}
 *     />
 *   );
 * }
 * ```
 */
export function Funnel({
  className,
  formatValue = value => value.toLocaleString(),
  steps,
}: FunnelProps) {
  const first = steps[0]?.value ?? 0;
  return (
    <ol className={cn('tap-ui-funnel', className)} data-slot="funnel">
      {steps.map((step, index) => {
        const share = first > 0 ? Math.round((step.value / first) * 100) : 0;
        return (
          <li className="tap-funnel__step" key={step.label}>
            <div className="tap-funnel__row">
              <span>{step.label}</span>
              <span className="tap-funnel__value">
                {formatValue(step.value)}
                {index > 0 ? `, ${share}%` : ''}
              </span>
            </div>
            <div aria-hidden="true" className="tap-funnel__track">
              <span
                className="tap-funnel__fill"
                style={{ width: `${Math.min(share, 100)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
