import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { OrderMonitoringComponent } from './order-monitoring.component';

describe('OrderMonitoringComponent grid selection', () => {
  it('keeps row selection but removes selection checkboxes', () => {
    TestBed.configureTestingModule({
      imports: [OrderMonitoringComponent],
      providers: [provideHttpClient(), provideNoopAnimations()]
    });
    const fixture = TestBed.createComponent(OrderMonitoringComponent);

    expect(fixture.componentInstance['gridOptions'].rowSelection).toEqual({
      mode: 'singleRow',
      checkboxes: false,
      enableClickSelection: true
    });
  });
});
