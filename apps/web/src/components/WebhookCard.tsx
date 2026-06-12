import * as React from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface WebhookCardProps {
  strategyId: string;
  host?: string;
  /** Shown once immediately after (re)generation, like a GitHub PAT (SPEC §8). */
  revealedSecret?: string;
  onRegenerate?: () => void;
}

/**
 * Displays the webhook URL for a strategy and a regenerate-secret button
 * (SPEC §8). Scaffold renders the URL; regeneration is wired in Phase 4.
 */
export function WebhookCard({
  strategyId,
  host = "https://<host>",
  revealedSecret,
  onRegenerate,
}: WebhookCardProps): JSX.Element {
  const webhookUrl = `${host}/api/webhook?strategy_id=${strategyId}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Webhook</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <code className="block break-all rounded bg-muted px-2 py-1 text-xs">{webhookUrl}</code>
        {revealedSecret ? (
          <p className="text-xs text-muted-foreground">
            Secret (shown once): <code className="font-mono">{revealedSecret}</code>
          </p>
        ) : null}
        <Button size="sm" variant="outline" onClick={onRegenerate}>
          Regenerate secret
        </Button>
      </CardContent>
    </Card>
  );
}
