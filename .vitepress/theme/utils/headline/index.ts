import { type Measurement, type Results } from '../../results/index.data.ts'
import { type HeadlineStat } from '../../types/headline/index.ts'

/**
 * Works out the figures under the hero from the benchmark results
 * @class
 */
export class Headline {
  /**
   * Every figure the results have, in order
   * @param results the loaded benchmark results
   */
  public static of(results: Results): readonly HeadlineStat[] {
    const single = Headline.netify(results.tcp?.echo)
    const cores = Headline.netify(results.tcpcores?.echo)

    const stats: (HeadlineStat | null)[] = [
      cores === null
        ? null
        : {
            value: `${(cores / 1_000_000).toFixed(1)}M`,
            unit: 'msg/s',
            text: 'TCP echo, 4 cores',
          },
      Headline.versus(results.tcp?.echo, 'Netty', "Netty's TCP echo, 1 core"),
      Headline.versus(
        results.websocket?.broadcast,
        'Colyseus',
        "Colyseus's broadcasts",
      ),
      single === null || cores === null
        ? null
        : {
            value: Headline.times(cores / single),
            unit: '',
            text: 'TCP throughput on 4 cores',
          },
    ]

    return stats.filter(
      (stat: HeadlineStat | null): stat is HeadlineStat => stat !== null,
    )
  }

  /**
   * Netify's figure on Bun, or null
   * @param rows one test's rows
   */
  private static netify(
    rows: readonly Measurement[] | undefined,
  ): number | null {
    return (
      rows?.find(
        (row: Measurement): boolean =>
          row.name === 'netify' && row.runtime === 'bun',
      )?.value ?? null
    )
  }

  /**
   * How many times faster Netify on Bun was, or null
   * @param rows one test's rows
   * @param rival the framework it's set against
   * @param text what the figure says
   */
  private static versus(
    rows: readonly Measurement[] | undefined,
    rival: string,
    text: string,
  ): HeadlineStat | null {
    const ours = Headline.netify(rows)
    const theirs = rows?.find(
      (row: Measurement): boolean => row.name === rival,
    )?.value
    if (ours === null || theirs === undefined || theirs <= 0) return null

    return { value: Headline.times(ours / theirs), unit: '', text }
  }

  /**
   * A ratio rounded down, one decimal under ten
   * @param ratio how many times bigger
   */
  private static times(ratio: number): string {
    const rounded =
      ratio < 10
        ? (Math.floor(ratio * 10) / 10).toFixed(1)
        : String(Math.floor(ratio))
    return `${rounded}×`
  }
}
