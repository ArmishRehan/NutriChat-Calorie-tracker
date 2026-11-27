import {
  isHealthy,
  markHealthy,
  markUnhealthy,
  orderByHealth,
  resetModelHealth,
  UNHEALTHY_FOR_MS,
} from '@/ai/modelHealth';

beforeEach(() => resetModelHealth());

describe('modelHealth', () => {
  const chain = ['a', 'b', 'c'];

  it('keeps preference order when all are healthy', () => {
    expect(orderByHealth(chain)).toEqual(['a', 'b', 'c']);
  });

  it('moves recently failed models to the back', () => {
    markUnhealthy('a', 1000);
    expect(orderByHealth(chain, 2000)).toEqual(['b', 'c', 'a']);
  });

  it('forgives a model after the cool-down', () => {
    markUnhealthy('a', 0);
    expect(isHealthy('a', UNHEALTHY_FOR_MS - 1)).toBe(false);
    expect(isHealthy('a', UNHEALTHY_FOR_MS)).toBe(true);
  });

  it('a success clears the mark', () => {
    markUnhealthy('b');
    markHealthy('b');
    expect(orderByHealth(chain)).toEqual(chain);
  });
});
