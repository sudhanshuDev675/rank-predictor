import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssets from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// The generated predictor and chapter routes have dynamicParams=false and
// require their pre-rendered entries. No external storage is needed.
export default defineCloudflareConfig({ incrementalCache: staticAssets });
