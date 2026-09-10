import { Routes } from '@angular/router';

import { SavedWatchListComponent } from './saved-watch-list/saved-watch-list.component';

export const WATCHLISTS_ROUTES: Routes = [
  {
    path: '',
    component: SavedWatchListComponent
  },
  {
    path: 'create',
    component: SavedWatchListComponent,
    data: { action: 'create' }
  },
  {
    path: ':id',
    component: SavedWatchListComponent
  }
];
