import { TestBed } from '@angular/core/testing';

import { PriceSpectrumBookComponent } from './price-spectrum-book.component';

describe('PriceSpectrumBookComponent', () => {
  it('keeps each total aligned with its fixed spectrum column', () => {
    const fixture = TestBed.createComponent(PriceSpectrumBookComponent);
    fixture.componentRef.setInput('totalBidQuantity', 3501);
    fixture.componentRef.setInput('totalBidOrders', 10);
    fixture.componentRef.setInput('totalOfferQuantity', 2888);
    fixture.componentRef.setInput('totalOfferOrders', 10);
    fixture.detectChanges();

    const book = fixture.nativeElement.querySelector('.price-spectrum-book') as HTMLElement;
    const table = fixture.nativeElement.querySelector('.price-spectrum-book__table') as HTMLElement;
    const bidTotal = fixture.nativeElement.querySelector('.price-spectrum-book__total--bid') as HTMLElement;
    const offerTotal = fixture.nativeElement.querySelector('.price-spectrum-book__total--offer') as HTMLElement;

    expect(bidTotal).not.toBeNull();
    expect(offerTotal).not.toBeNull();
    expect(getComputedStyle(book).overflowX).toBe('auto');
    expect(getComputedStyle(table).minWidth).toBe('480px');
    expect(getComputedStyle(bidTotal).gridColumnStart).toBe('1');
    expect(getComputedStyle(bidTotal).textAlign).toBe('right');
    expect(getComputedStyle(offerTotal).gridColumnStart).toBe('3');
    expect(getComputedStyle(offerTotal).textAlign).toBe('left');
  });
});
