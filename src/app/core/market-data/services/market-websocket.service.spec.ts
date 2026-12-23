import { TestBed } from '@angular/core/testing';
import { EMPTY } from 'rxjs';

import { MarketAuthService } from './market-auth.service';
import { MarketWebsocketService } from './market-websocket.service';
import { ReconnectStrategyService } from './reconnect-strategy.service';

describe('MarketWebsocketService', () => {
  it('recognizes the feeder authentication acknowledgement', () => {
    TestBed.configureTestingModule({
      providers: [
        MarketWebsocketService,
        {
          provide: MarketAuthService,
          useValue: { accessToken$: EMPTY }
        },
        {
          provide: ReconnectStrategyService,
          useValue: { nextWebSocketDelay: () => 0 }
        }
      ]
    });

    const service = TestBed.inject(MarketWebsocketService);
    const acknowledged = (
      service as unknown as {
        isAuthenticationAcknowledged(message: Record<string, unknown>): boolean;
      }
    ).isAuthenticationAcknowledged({
      event_type: 'system',
      message: 'Authenticated successfully.'
    });

    expect(acknowledged).toBeTrue();
  });
});
