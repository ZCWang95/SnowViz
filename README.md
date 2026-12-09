# SnowViz

A snow coverage visualization platform built using HTML, CSS and leaflet.js. 

Basemaps includes streets, terrain, topographic and Planet Labs bi-weekly imagery.

Snowmaps includes SNODAS DEPTH and SWANN SWE.

Overlay includes SNOTEL station locations and watershed boundary at HU2-8.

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
| `PLANET_API_KEY` | secret | Planet API key for the basemap layers (it ends up in the public JS) |

Data URLs are relative to the site's domain (`DATA_BASE_URL` in `layers.js`), so the app must be
opened through the CloudFront URL rather than from a local file.
