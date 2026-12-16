import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

if (environment.production) {
  enableProdMode();
}

// Non-production builds are marked in the browser tab so Dev is never mistaken for Prod.
// (index.html and index.prod.html must stay identical, so this is done here, not in the HTML.)
if (!environment.production) {
  document.title = document.title.replace(/^AiSaarthi\b/, 'AiSaarthi (Dev)');
}

platformBrowserDynamic()
  .bootstrapModule(AppModule)
  .catch((err) => console.error(err));
