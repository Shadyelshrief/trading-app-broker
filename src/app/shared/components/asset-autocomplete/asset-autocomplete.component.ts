import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

interface SymbolAssetOption {
  symbolId: string;
  symbolName: string;
  market?: string;
  marketShortName?: string;
}

interface ChartAssetOption {
  id: string;
  name: string;
  market?: string;
  marketShortName?: string;
}

export type AssetAutocompleteOption = SymbolAssetOption | ChartAssetOption;

@Component({
  selector: 'app-asset-autocomplete',
  standalone: true,
  imports: [ReactiveFormsModule, MatAutocompleteModule, MatFormFieldModule, MatInputModule],
  templateUrl: './asset-autocomplete.component.html',
  styleUrl: './asset-autocomplete.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssetAutocompleteComponent<T extends AssetAutocompleteOption = AssetAutocompleteOption> {
  @Input({ required: true }) control!: FormControl<string | T>;
  @Input() options: readonly T[] = [];
  @Input() label = 'Symbol';
  @Input() placeholder = 'Search symbol ID or name';
  @Input() required = false;

  @Output() assetSelected = new EventEmitter<T>();
  @Output() cleared = new EventEmitter<void>();

  readonly displayAsset = (value: string | T | null): string =>
    typeof value === 'string' ? value : value ? `${this.assetId(value)} - ${this.assetName(value)}` : '';

  protected assetId(asset: T): string {
    return 'symbolId' in asset ? asset.symbolId : asset.id;
  }

  protected assetName(asset: T): string {
    return 'symbolName' in asset ? asset.symbolName : asset.name;
  }

  protected assetMarket(asset: T): string {
    return asset.market ?? asset.marketShortName ?? '';
  }

  protected trackAsset(asset: T): string {
    return `${this.assetId(asset)}:${this.assetMarket(asset)}`;
  }

  protected clear(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.control.setValue('');
    this.cleared.emit();
  }
}
