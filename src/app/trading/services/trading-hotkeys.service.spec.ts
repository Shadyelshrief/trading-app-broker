import { hasFocusWithin } from '../../shared/utils/keyboard-shortcut.util';
import { ScreenSelectionService } from '../../shared/services/screen-selection.service';
import { buildTradingHotkeyTarget, resolveTradingHotkey } from './trading-hotkeys.service';

const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);
const symbolRow = { symbolId: 'ADNH', market: 'ADX', symbolName: 'ADNH Catering', clientId: 'C-1' };

describe('resolveTradingHotkey', () => {
  it('maps F1-F12 to the TradeNetX screens', () => {
    expect(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'].map((k) => resolveTradingHotkey(key({ key: k })))).toEqual([
      'buy',
      'sell',
      'client-search',
      'portfolio-positioning',
      'depth-price',
      'depth-order',
      'news',
      'order-monitoring',
      'cancel-order',
      'chart',
      'modify-order',
      'confirm-order'
    ]);
  });

  it('ignores other keys and modified function keys', () => {
    expect(resolveTradingHotkey(key({ key: 'Enter' }))).toBeNull();
    expect(resolveTradingHotkey(key({ key: 'F5', ctrlKey: true }))).toBeNull();
    expect(resolveTradingHotkey(key({ key: 'F1', shiftKey: true }))).toBeNull();
  });
});

describe('buildTradingHotkeyTarget', () => {
  it('prefills the order ticket from the selected symbol row', () => {
    const target = buildTradingHotkeyTarget('sell', symbolRow);

    expect(target?.descriptor.type).toBe('order-entry');
    expect(target?.descriptor.state.title).toBe('Sell Order - ADNH');
    expect(target?.descriptor.state.context?.['side']).toBe('sell');
    expect((target?.descriptor.state.context?.['order'] as Record<string, unknown>)['clientId']).toBe('C-1');
    expect(target?.reuseDocked).toBeFalse();
  });

  it('prefills only the client when the selected row has no symbol', () => {
    const target = buildTradingHotkeyTarget('buy', { clientId: 'C-9', clientName: 'Client Nine' });

    expect(target?.descriptor.state.title).toBe('Buy Order');
    expect(target?.descriptor.state.context).toEqual({ side: 'buy', order: { clientId: 'C-9', clientName: 'Client Nine' } });
  });

  it('opens a blank ticket with nothing selected', () => {
    expect(buildTradingHotkeyTarget('buy', null)?.descriptor.state.context).toEqual({ side: 'buy' });
  });

  it('opens market depth for the selected symbol', () => {
    const target = buildTradingHotkeyTarget('depth-price', symbolRow);

    expect(target?.descriptor.type).toBe('market-depth-by-price');
    expect(target?.descriptor.state.context?.['symbol']).toEqual(jasmine.objectContaining({ symbolId: 'ADNH', market: 'ADX' }));
    expect(target?.reuseDocked).toBeFalse();
  });

  it('reuses a docked screen when there is nothing to prefill', () => {
    expect(buildTradingHotkeyTarget('depth-order', null)).toEqual(jasmine.objectContaining({ reuseDocked: true }));
    expect(buildTradingHotkeyTarget('client-search', symbolRow)?.descriptor.type).toBe('client-search');
    expect(buildTradingHotkeyTarget('portfolio-positioning', null)?.descriptor.type).toBe('portfolio-positioning');
  });

  it('sends cancel and modify to Order Monitoring, and leaves F12 to the ticket', () => {
    expect(buildTradingHotkeyTarget('cancel-order', null)?.descriptor.type).toBe('order-monitoring');
    expect(buildTradingHotkeyTarget('modify-order', null)?.descriptor.type).toBe('order-monitoring');
    expect(buildTradingHotkeyTarget('confirm-order', symbolRow)).toBeNull();
  });
});

describe('ScreenSelectionService', () => {
  let service: ScreenSelectionService;
  let panelA: HTMLElement;
  let panelB: HTMLElement;
  let gridA: HTMLElement;
  let gridB: HTMLElement;

  beforeEach(() => {
    service = new ScreenSelectionService();
    [panelA, panelB] = [document.createElement('div'), document.createElement('div')];
    panelA.className = panelB.className = 'lm_content';
    [gridA, gridB] = [document.createElement('div'), document.createElement('div')];
    panelA.appendChild(gridA);
    panelB.appendChild(gridB);
    document.body.append(panelA, panelB);
  });

  afterEach(() => {
    panelA.remove();
    panelB.remove();
  });

  it('prefers the selection in the focused panel over the latest one', () => {
    service.record(gridA, { symbolId: 'A' });
    service.record(gridB, { symbolId: 'B' });
    const input = document.createElement('input');
    panelA.appendChild(input);
    input.focus();

    expect(hasFocusWithin(panelA)).toBeTrue();
    expect(service.resolve(document.activeElement)).toEqual({ symbolId: 'A' });
  });

  it('falls back to the latest selection and forgets destroyed grids', () => {
    service.record(gridA, { symbolId: 'A' });
    service.record(gridB, { symbolId: 'B' });

    expect(service.resolve(null)).toEqual({ symbolId: 'B' });

    service.forget(gridB);
    expect(service.resolve(null)).toEqual({ symbolId: 'A' });
  });
});
