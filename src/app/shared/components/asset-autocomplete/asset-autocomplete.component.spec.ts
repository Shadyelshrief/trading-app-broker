import { FormControl } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import { AssetAutocompleteComponent, AssetAutocompleteOption } from './asset-autocomplete.component';

describe('AssetAutocompleteComponent', () => {
  it('displays a selected asset using its symbol ID and name', () => {
    TestBed.configureTestingModule({
      imports: [AssetAutocompleteComponent, NoopAnimationsModule]
    });
    const fixture = TestBed.createComponent(AssetAutocompleteComponent<AssetAutocompleteOption>);
    const control = new FormControl<string | AssetAutocompleteOption>('', { nonNullable: true });
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();

    expect(fixture.componentInstance.displayAsset({
      symbolId: 'EMAAR',
      symbolName: 'Emaar Properties',
      market: 'DFM'
    })).toBe('EMAAR - Emaar Properties');
  });

  it('clears typed or selected assets from its bound control', () => {
    TestBed.configureTestingModule({
      imports: [AssetAutocompleteComponent, NoopAnimationsModule]
    });
    const fixture = TestBed.createComponent(AssetAutocompleteComponent<AssetAutocompleteOption>);
    const control = new FormControl<string | AssetAutocompleteOption>({
      symbolId: 'EMAAR',
      symbolName: 'Emaar Properties',
      market: 'DFM'
    }, { nonNullable: true });
    let clearEvents = 0;
    fixture.componentRef.setInput('control', control);
    fixture.componentInstance.cleared.subscribe(() => clearEvents++);
    fixture.detectChanges();

    const clearButton = fixture.nativeElement.querySelector('[aria-label="Clear asset"]') as HTMLButtonElement | null;
    expect(clearButton).not.toBeNull();

    clearButton?.click();
    fixture.detectChanges();

    expect(control.value).toBe('');
    expect(clearEvents).toBe(1);
  });
});
