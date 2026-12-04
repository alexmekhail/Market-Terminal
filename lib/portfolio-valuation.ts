import type { PortfolioPosition } from '@/types';

type Position = Pick<PortfolioPosition, 'shares' | 'avg_buy_price'>;

export type ValuedPosition<T extends Position = PortfolioPosition> = T & {
  currentPrice?: number;
  currentValue?: number;
  gainLoss?: number;
  gainLossPercent?: number;
};

export function valuePosition<T extends Position>(position: T, currentPrice?: number): ValuedPosition<T> {
  if (currentPrice === undefined) return position;
  const currentValue = currentPrice * position.shares;
  const costBasis = position.avg_buy_price * position.shares;
  const gainLoss = currentValue - costBasis;
  const gainLossPercent = costBasis !== 0 ? (gainLoss / costBasis) * 100 : 0;
  return { ...position, currentPrice, currentValue, gainLoss, gainLossPercent };
}
