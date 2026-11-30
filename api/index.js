// Vercel serverless entry point. Static files in public/ are served by the
// platform; vercel.json rewrites every other path here.
import { createHandler } from '../src/app.js';

export default createHandler();
