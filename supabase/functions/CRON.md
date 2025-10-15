# Cron Job Configuration for Supabase Edge Functions

This document describes the automated scheduling setup for the MacShop Radar scraper and statistics jobs.

## Overview

- `scrape-ptt` Edge Function: runs every 5 minutes to ingest new posts.
- `calculate-stats` Edge Function: runs every 30 minutes to refresh aggregates (Requirements: 2.1, 2.2, 8.5).

## Configuration

The cron schedules are defined in `supabase/config.toml`:

```toml
[functions.scrape-ptt.schedule]
enabled = true
cron = "*/5 * * * *"

[functions.calculate-stats.schedule]
enabled = true
cron = "*/30 * * * *"
```

### Cron Format

The cron expression uses standard Unix cron syntax:

```
*/5 * * * *
│   │ │ │ │
│   │ │ │ └─ day of week (0 - 7) (Sunday = 0 or 7)
│   │ │ └─── month (1 - 12)
│   │ └───── day of month (1 - 31)
│   └─────── hour (0 - 23)
└─────────── minute (0 - 59)
```

`*/5 * * * *` = Every 5 minutes, every hour, every day

### Common Schedules

If you need to adjust the frequency:

```toml
# Every minute (high frequency, not recommended for production)
cron = "* * * * *"

# Every 10 minutes
cron = "*/10 * * * *"

# Every 15 minutes
cron = "*/15 * * * *"

# Every hour (at minute 0)
cron = "0 * * * *"

# Every 6 hours
cron = "0 */6 * * *"

# Once per day at 3:00 AM
cron = "0 3 * * *"
```

## Execution Logging

Every scrape execution is logged to the `scrape_execution_log` table with:

- **Execution ID**: Unique identifier for each run
- **Status**: `running`, `success`, `failed`, or `partial`
- **Metrics**: Posts processed, inserted, failed
- **Timestamps**: Start and completion times
- **Errors**: Detailed error messages if failures occur

### Monitoring Queries

Check recent execution status:

```sql
-- View recent scrape runs
SELECT
  started_at,
  completed_at,
  status,
  posts_processed,
  posts_inserted,
  posts_failed,
  stopped_early,
  error_message
FROM scrape_execution_log
ORDER BY started_at DESC
LIMIT 20;
```

View 24-hour summary:

```sql
-- Summary of last 24 hours
SELECT * FROM scrape_execution_summary;
```

Find failures:

```sql
-- Recent failures
SELECT
  started_at,
  completed_at,
  error_message,
  error_details
FROM scrape_execution_log
WHERE status = 'failed'
ORDER BY started_at DESC
LIMIT 10;
```

## Deployment

### Local Development

Cron jobs don't run automatically in local development. To test:

```bash
# Start Supabase locally
supabase start

# Manually invoke the function
curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/scrape-ptt' \
  --header 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
```

### Production Deployment

1. Deploy the Edge Function:

```bash
supabase functions deploy scrape-ptt
```

2. Set environment variables (if not already set):

```bash
supabase secrets set SUPABASE_URL=your-project-url
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

3. The cron schedule from `config.toml` will be automatically applied when you deploy.

4. Verify the schedules in Supabase Dashboard:
   - Go to Edge Functions → scrape-ptt / calculate-stats
   - Check the "Schedules" tab

## Monitoring & Alerts

### Health Checks

Create alerts based on execution logs:

1. **No successful runs in 15+ minutes**:
   - Indicates scraper may be down or failing repeatedly

2. **High failure rate**:
   - Check `scrape_execution_log` for `status = 'failed'`
   - Review `error_message` and `error_details`

3. **No new posts inserted**:
   - If `posts_inserted = 0` for multiple consecutive runs
   - May indicate PTT feed issues or all posts already scraped

### Example Alert Queries

```sql
-- Alert: No successful run in last 15 minutes
SELECT COUNT(*) = 0 AS should_alert
FROM scrape_execution_log
WHERE status = 'success'
  AND started_at >= now() - interval '15 minutes';

-- Alert: Failure rate > 50% in last hour
SELECT
  CAST(COUNT(*) FILTER (WHERE status = 'failed') AS FLOAT) /
  NULLIF(COUNT(*), 0) > 0.5 AS should_alert
FROM scrape_execution_log
WHERE started_at >= now() - interval '1 hour';
```

## Disabling Cron Jobs

To temporarily disable automated scraping:

1. Edit `supabase/config.toml`:

```toml
[functions.scrape-ptt.schedule]
enabled = false  # Changed from true
cron = "*/5 * * * *"
```

2. Redeploy:

```bash
supabase functions deploy scrape-ptt
```

The function will still be manually invocable but won't run on schedule.

## Troubleshooting

### Cron not running

1. Check function is deployed: `supabase functions list`
2. Verify schedule is enabled in Supabase Dashboard
3. Check logs: `supabase functions logs scrape-ptt`
4. Ensure environment variables are set

### High failure rate

1. Check execution logs for error patterns
2. Verify PTT website is accessible
3. Check database connection and credentials
4. Review rate limiting on PTT's end

### No new posts

This is normal behavior when:
- All recent posts already exist in database
- Scraper correctly stops early (check `stopped_early = true`)
- PTT forum has low activity

## Best Practices

1. **Monitor execution logs regularly** - Set up alerts for failures
2. **Review error patterns** - Identify recurring issues
3. **Adjust frequency as needed** - Balance freshness vs. load
4. **Test locally first** - Before deploying schedule changes
5. **Keep backup of config** - Document any custom schedules

## Related Files

- `supabase/config.toml` - Cron configuration
- `supabase/functions/scrape-ptt/index.ts` - Edge Function code
- `supabase/migrations/*_create_scrape_execution_log.sql` - Logging table schema
- `supabase/functions/scrape-ptt/README.md` - Function documentation
