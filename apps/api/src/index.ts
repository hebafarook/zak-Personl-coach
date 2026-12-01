import { createApp } from './app';
import { migrate } from './migrate';

const port = Number(process.env.PORT ?? 4000);
migrate().then(() => createApp().listen(port, () => console.log(`ZAK API listening on :${port}`)));
