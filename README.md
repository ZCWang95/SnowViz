# SnowViz

A snow coverage visualization platform built using HTML, CSS and leaflet.js. 

**Live site:** https://asu-chi-snowviz.s3.us-west-2.amazonaws.com/app/index.html
(also served at https://dcg3uylmxdaod.cloudfront.net/)

Basemaps includes streets, terrain, topographic and Planet Labs bi-weekly imagery.

Snowmaps includes SNODAS DEPTH and SWANN SWE.

Overlay includes SNOTEL station locations and watershed boundary at HU2-8.

## Split view

**Split view**, beside the calendar, compares two dates on one map: the left date on one side of a draggable
divider and the right date on the other. Pick the dates in the bar at the top; the lists show the dates with
imagery in the current view. The right date is also the calendar's date, so turning split view off (the same
button, or **Turn off** in the bar) goes back to that single day. It works for PS Daily, Snow Cover and SWE
(`js/split_view.js`).

## Deployment

The site is hosted on AWS: S3 (`s3://<bucket>/app/`) behind CloudFront, which also serves the map
data under `/data` (Planet daily tiles from [cloud-tile-service](https://github.com/ZCWang95/cloud-tile-service),
`ps_daily.txt`, and the other layers). The infrastructure is defined in that repo's `infra/`.

Every push to `main` runs `.github/workflows/deploy.yml`, which uploads this repository to S3 and
clears the CloudFront cache. It needs these repository settings (Settings → Secrets and variables →
Actions), with values from `terraform output` in cloud-tile-service:

| Name | Kind | Value |
|---|---|---|
| `AWS_ROLE_ARN` | variable | `frontend_deploy_role_arn` |
| `S3_BUCKET` | variable | `bucket` |
| `CLOUDFRONT_DISTRIBUTION_ID` | variable | `cloudfront_distribution_id` |
| `PUBLIC_SITE_BUCKET` | variable | `public_site_bucket` (optional: also publish to https://asu-chi-snowviz.s3.us-west-2.amazonaws.com/app/index.html) |

Data and Planet basemap URLs (`DATA_BASE_URL` and `PLANET_TILES_URL` in `layers.js`) are relative on the
CloudFront domain and point at CloudFront from anywhere else, so the public S3 copy (and a local file)
load the same data.
Planet basemaps are requested from `/planet-tiles/...`; CloudFront adds the Planet API key on the
server side, so the key is not in this repository, the workflow, or the browser. Set it with
`scripts/set_planet_key.sh` in cloud-tile-service. The old `PLANET_API_KEY` repository secret is no
longer used and can be deleted.
