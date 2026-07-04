import React, { useState } from "react";
import {
  useGetVipStatus,
  useGetVipStats,
  useListVipSpins,
  useListVipWhites,
  useConnectVipStream,
  useDisconnectVipStream,
  useImportVipSpins,
  useClearVipSpins,
  useGetVipDebugStream,
  useExportVipSpins,
  getGetVipStatusQueryKey,
  getGetVipStatsQueryKey,
  getListVipSpinsQueryKey,
  getListVipWhitesQueryKey,
  getGetVipDebugStreamQueryKey,
  getExportVipSpinsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  Activity, Play, Square, Download, Upload, Trash2, 
  Terminal, ShieldAlert, Diamond, AlertTriangle, RefreshCw, Eye
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const REFETCH_INTERVAL = 4000;

function DistributionChart({ data, label, maxBuckets, isMinute = false }: { data?: any[], label: string, maxBuckets: number, isMinute?: boolean }) {
  if (!data || data.length === 0) {
    return <div className="h-[80px] flex items-center justify-center text-muted-foreground text-xs">No data</div>;
  }
  
  const maxSpins = Math.max(...data.map(d => d.totalSpins), 1);
  const maxWhites = Math.max(...data.map(d => d.whiteCount), 1);

  return (
    <div className="flex flex-col gap-1 w-full">
      <div className="text-[10px] font-mono text-muted-foreground flex justify-between">
        <span>{label}</span>
      </div>
      <div className="h-[120px] flex items-end gap-[1px] md:gap-[2px] w-full">
        {Array.from({ length: maxBuckets }).map((_, i) => {
          const bucket = data.find(d => d.bucket === i);
          const heightPct = bucket ? (bucket.totalSpins / maxSpins) * 100 : 0;
          const whiteHeightPct = bucket && bucket.totalSpins > 0 ? (bucket.whiteCount / bucket.totalSpins) * 100 : 0;
          
          return (
            <div key={i} className="relative flex-1 bg-border/30 rounded-t-sm group" title={`Bucket ${i}: ${bucket?.totalSpins || 0} total, ${bucket?.whiteCount || 0} whites`}>
              {bucket && (
                <div 
                  className="absolute bottom-0 w-full bg-secondary transition-all" 
                  style={{ height: `${heightPct}%` }}
                >
                  <div 
                    className="absolute bottom-0 w-full bg-primary" 
                    style={{ height: `${whiteHeightPct}%` }}
                  />
                </div>
              )}
              {/* Hover overlay */}
              <div className="absolute inset-0 z-10 opacity-0 group-hover:opacity-100 bg-white/10" />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground font-mono mt-1">
        <span>0</span>
        <span>{Math.floor(maxBuckets / 2)}</span>
        <span>{maxBuckets - 1}</span>
      </div>
    </div>
  );
}

export default function Home() {
  const queryClient = useQueryClient();

  // Queries
  const { data: status, isLoading: loadingStatus } = useGetVipStatus({
    query: { queryKey: getGetVipStatusQueryKey(), refetchInterval: REFETCH_INTERVAL }
  });
  
  const { data: stats, isLoading: loadingStats } = useGetVipStats({
    query: { queryKey: getGetVipStatsQueryKey(), refetchInterval: REFETCH_INTERVAL }
  });

  const { data: spins, isLoading: loadingSpins } = useListVipSpins(
    { limit: 120 }, 
    { query: { queryKey: getListVipSpinsQueryKey({ limit: 120 }), refetchInterval: REFETCH_INTERVAL } }
  );

  const { data: whites, isLoading: loadingWhites } = useListVipWhites(
    { limit: 20 },
    { query: { queryKey: getListVipWhitesQueryKey({ limit: 20 }), refetchInterval: REFETCH_INTERVAL } }
  );

  const { data: debugStream, refetch: fetchDebug, isFetching: loadingDebug } = useGetVipDebugStream({ 
    query: { enabled: false, queryKey: getGetVipDebugStreamQueryKey() } 
  });

  const { refetch: fetchExport, isFetching: loadingExport } = useExportVipSpins({ 
    query: { enabled: false, queryKey: getExportVipSpinsQueryKey() } 
  });

  // Mutations
  const connectStream = useConnectVipStream();
  const disconnectStream = useDisconnectVipStream();
  const importSpins = useImportVipSpins();
  const clearSpins = useClearVipSpins();

  const handleConnect = () => {
    connectStream.mutate(undefined, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetVipStatusQueryKey() })
    });
  };

  const handleDisconnect = () => {
    disconnectStream.mutate(undefined, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetVipStatusQueryKey() })
    });
  };

  const [importJson, setImportJson] = useState("");
  const handleImport = () => {
    try {
      const records = JSON.parse(importJson);
      importSpins.mutate({ data: { records } }, {
        onSuccess: () => {
          setImportJson("");
          queryClient.invalidateQueries();
        }
      });
    } catch (e) {
      alert("Invalid JSON");
    }
  };

  const handleClear = () => {
    if (confirm("Clear all data?")) {
      clearSpins.mutate(undefined, {
        onSuccess: () => queryClient.invalidateQueries()
      });
    }
  };

  const handleExport = async () => {
    const result = await fetchExport();
    if (result.data) {
       const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(result.data.spins, null, 2));
       const downloadAnchorNode = document.createElement('a');
       downloadAnchorNode.setAttribute("href", dataStr);
       downloadAnchorNode.setAttribute("download", "b35al-vip-spins.json");
       document.body.appendChild(downloadAnchorNode);
       downloadAnchorNode.click();
       downloadAnchorNode.remove();
    }
  };

  const handleDebug = () => {
    fetchDebug();
  };

  const getSemaphoreColor = (level?: string) => {
    switch(level) {
      case "diamond": return "bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)]";
      case "green": return "bg-green-500 text-white shadow-[0_0_15px_rgba(34,197,94,0.5)]";
      case "yellow": return "bg-yellow-500 text-black shadow-[0_0_15px_rgba(234,179,8,0.5)]";
      case "red": return "bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.5)]";
      default: return "bg-gray-800 text-muted-foreground border border-border";
    }
  };

  const getChipColor = (color: string) => {
    if (color === 'white') return "bg-primary text-primary-foreground border-2 border-primary-foreground/20 shadow-[0_0_8px_rgba(255,255,255,0.4)]";
    if (color === 'red') return "bg-destructive text-destructive-foreground";
    return "bg-[#111111] border border-white/10 text-white";
  };

  if (loadingStatus && !status) {
    return (
      <div className="min-h-screen bg-background text-foreground p-8 flex flex-col gap-6">
        <Skeleton className="h-16 w-full bg-card" />
        <div className="grid grid-cols-12 gap-6">
          <Skeleton className="h-[400px] col-span-8 bg-card" />
          <Skeleton className="h-[400px] col-span-4 bg-card" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-6 font-sans antialiased overflow-x-hidden">
      
      {/* HEADER */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-border/50 pb-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-3 uppercase font-mono">
            <Activity className="text-primary h-6 w-6" />
            B35AL VIP ANALYTICS <span className="text-muted-foreground font-light ml-2 text-lg">— Double VIP Betou</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-2 font-mono">
            STATUS: 
            <span className="flex items-center gap-1.5 font-bold">
              <span className={`h-2 w-2 rounded-full ${status?.connected ? 'bg-green-500 animate-pulse shadow-[0_0_5px_#22c55e]' : 'bg-red-500'}`} />
              {status?.connected ? 'CONNECTED' : (status?.connecting ? 'CONNECTING...' : 'DISCONNECTED')}
            </span>
            <span className="mx-2 text-border">/</span>
            TRACKED: <span className="text-foreground font-bold">{status?.totalSpins.toLocaleString() || 0}</span>
            <span className="mx-2 text-border">/</span>
            WHITES: <span className="text-foreground font-bold">{status?.whiteCount.toLocaleString() || 0}</span>
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          {status?.connected ? (
            <Button variant="destructive" size="sm" onClick={handleDisconnect} disabled={disconnectStream.isPending} className="font-mono text-xs font-bold">
              <Square className="h-3.5 w-3.5 mr-2" /> STOP STREAM
            </Button>
          ) : (
            <Button variant="default" size="sm" onClick={handleConnect} disabled={connectStream.isPending} className="font-mono text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90">
              <Play className="h-3.5 w-3.5 mr-2" /> CONNECT STREAM
            </Button>
          )}

          {/* Data Controls Dialog */}
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8 bg-card border-border"><Terminal className="h-4 w-4 text-muted-foreground" /></Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] bg-card border-border shadow-2xl">
              <DialogHeader>
                <DialogTitle className="font-mono uppercase tracking-wider text-sm">System Terminal</DialogTitle>
              </DialogHeader>
              <div className="grid gap-6 py-4">
                
                <div className="flex gap-2 border-b border-border/50 pb-6">
                  <Button variant="outline" className="flex-1 font-mono text-xs" onClick={handleExport} disabled={loadingExport}>
                    {loadingExport ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                    EXPORT JSON
                  </Button>
                  <Button variant="outline" className="flex-1 font-mono text-xs" onClick={handleDebug} disabled={loadingDebug}>
                    {loadingDebug ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Eye className="h-4 w-4 mr-2" />}
                    DEBUG STREAM
                  </Button>
                  <Button variant="destructive" className="flex-1 font-mono text-xs" onClick={handleClear} disabled={clearSpins.isPending}>
                    <Trash2 className="h-4 w-4 mr-2" /> CLEAR DATA
                  </Button>
                </div>

                <div className="flex flex-col gap-2">
                  <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase">Import JSON</h4>
                  <Textarea 
                    value={importJson} 
                    onChange={(e) => setImportJson(e.target.value)} 
                    placeholder='[{"number": 0, "color": "white"}]' 
                    className="font-mono text-xs h-32 bg-[#0a0a0a] border-border text-green-400"
                  />
                  <Button size="sm" onClick={handleImport} disabled={importSpins.isPending || !importJson} className="w-fit font-mono text-xs">
                    <Upload className="h-4 w-4 mr-2" /> RUN IMPORT
                  </Button>
                </div>

                {debugStream && (
                  <div className="flex flex-col gap-2 bg-[#0a0a0a] p-3 rounded-md border border-border">
                    <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase flex items-center justify-between">
                      Debug Output 
                      <span className={debugStream.ok ? "text-green-500" : "text-red-500"}>{debugStream.ok ? "OK" : "ERROR"}</span>
                    </h4>
                    <div className="font-mono text-[10px] text-muted-foreground whitespace-pre-wrap break-all max-h-40 overflow-y-auto custom-scrollbar">
                      {JSON.stringify(debugStream, null, 2)}
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {/* MAIN DASHBOARD */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
        
        {/* LEFT COLUMN: HERO STATS & RECENT & HISTORY */}
        <div className="xl:col-span-8 flex flex-col gap-4 lg:gap-6">
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
            {/* SEMAPHORE STATUS */}
            <Card className="border-border bg-card lg:col-span-1 shadow-sm">
              <CardContent className="p-5 flex flex-col justify-between h-full min-h-[140px]">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">Status Level</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">Score: <span className="text-foreground">{stats?.semaphore.score.toFixed(1) || "0.0"}</span></p>
                </div>
                
                <div className="flex items-center gap-4">
                  <div className={`h-12 w-12 rounded-full flex items-center justify-center shrink-0 ${getSemaphoreColor(stats?.semaphore.level)} transition-all duration-500`}>
                    {stats?.semaphore.level === 'diamond' ? <Diamond className="h-5 w-5 fill-white" /> : <AlertTriangle className="h-5 w-5" />}
                  </div>
                  <div className="overflow-hidden">
                    <h2 className="text-xl font-bold font-mono uppercase tracking-tight truncate">{stats?.semaphore.label || "WAITING"}</h2>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-tight mt-1">{stats?.semaphore.description || "Gathering data..."}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* HERO STATS GRID */}
            <div className="grid grid-cols-2 gap-4 lg:col-span-2">
              <Card className="border-border bg-card shadow-sm">
                <CardContent className="p-4 flex flex-col justify-center h-full">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">Overall White %</p>
                  <p className="text-3xl font-black font-mono text-primary">
                    {stats?.overallWhitePercent ? stats.overallWhitePercent.toFixed(2) : "0.00"}%
                  </p>
                </CardContent>
              </Card>
              
              <Card className="border-border bg-card shadow-sm relative overflow-hidden">
                <div className={`absolute inset-0 bg-primary/5 transition-opacity duration-1000 ${((stats?.currentAbsence || 0) > (stats?.averageGap || 999)) ? 'opacity-100' : 'opacity-0'}`} />
                <CardContent className="p-4 flex flex-col justify-center h-full relative z-10">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">Current Absence</p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-3xl font-black font-mono text-foreground">{stats?.currentAbsence ?? 0}</p>
                    <p className="text-xs font-mono text-muted-foreground">avg: {stats?.averageGap.toFixed(1) || 0}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* RECENT SPINS STRIP */}
          <Card className="border-border bg-card shadow-sm">
            <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                <span>Live Feed (Recent 120)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="flex flex-wrap gap-[4px] md:gap-1.5 h-[160px] overflow-y-auto content-start items-start pr-2 custom-scrollbar">
                {spins?.map((spin, i) => (
                  <div 
                    key={`${spin.id}-${i}`} 
                    className={`flex items-center justify-center h-7 w-7 md:h-8 md:w-8 rounded-[4px] font-mono text-xs md:text-sm font-bold transition-all duration-300 ${getChipColor(spin.color)} ${i === 0 ? 'ring-2 ring-primary/80 ring-offset-2 ring-offset-background animate-pulse shadow-md z-10 scale-110 md:scale-100' : ''}`}
                    title={`Spin #${spin.id} - ${spin.color} - ${new Date(spin.createdAt).toLocaleTimeString()}`}
                  >
                    {spin.number}
                  </div>
                ))}
                {!spins?.length && <p className="text-muted-foreground text-xs w-full text-center py-8 font-mono">WAITING FOR FEED...</p>}
              </div>
            </CardContent>
          </Card>

          {/* DISTRIBUTION CHARTS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
            <Card className="border-border bg-card shadow-sm">
              <CardContent className="p-4 pt-5">
                <DistributionChart data={stats?.byHour} label="DISTRIBUTION BY HOUR (0-23)" maxBuckets={24} />
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-sm">
              <CardContent className="p-4 pt-5">
                <DistributionChart data={stats?.byMinute} label="DISTRIBUTION BY MINUTE (0-59)" maxBuckets={60} isMinute={true} />
              </CardContent>
            </Card>
          </div>

        </div>

        {/* RIGHT COLUMN: FREQUENCY & WHITES HISTORY */}
        <div className="xl:col-span-4 flex flex-col gap-4 lg:gap-6">
          
          {/* WINDOWS */}
          <Card className="border-border bg-card shadow-sm">
            <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">Time & Recency Windows</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border/50">
                {[stats?.last100, stats?.last300, stats?.frequency24h, stats?.frequency7d, stats?.frequency30d].filter(Boolean).map((win, i) => (
                  <div key={i} className="p-3 px-4 flex items-center justify-between hover:bg-white/5 transition-colors group">
                    <div>
                      <p className="font-bold text-xs font-mono text-foreground/90 group-hover:text-foreground">{win?.label}</p>
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">W: {win?.whiteCount} / {win?.totalSpins}</p>
                    </div>
                    <div className="text-right flex flex-col items-end">
                      <p className={`font-mono text-sm font-black ${((win?.whitePercent || 0) > 7.1) ? 'text-primary' : 'text-foreground'}`}>
                        {(win?.whitePercent || 0).toFixed(2)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* QUADRANTS */}
          <Card className="border-border bg-card shadow-sm">
            <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">Day Quadrants (00-06-12-18)</CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-4">
              {stats?.quadrants?.map(quad => (
                <div key={quad.quadrant} className="group">
                  <div className="flex justify-between text-[10px] font-mono mb-1.5 uppercase">
                    <span className="font-bold text-muted-foreground group-hover:text-foreground transition-colors">{quad.label}</span>
                    <span className="text-muted-foreground">
                      <span className="text-foreground font-bold">{quad.whitePercent.toFixed(1)}%</span> ({quad.whiteCount})
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${quad.whitePercent > 7.1 ? 'bg-primary' : 'bg-muted-foreground'}`} 
                      style={{ width: `${Math.min(quad.whitePercent * 4, 100)}%` }} // Scaled up slightly for visual diff
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* WHITES HISTORY */}
          <Card className="border-border bg-card shadow-sm flex-1 flex flex-col">
            <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50 shrink-0">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">Recent Whites</CardTitle>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-hidden relative min-h-[200px]">
              <div className="absolute inset-0 overflow-y-auto custom-scrollbar p-2">
                <div className="flex flex-col gap-1">
                  {whites?.map((white) => (
                    <div key={white.id} className="flex items-center justify-between p-2 rounded bg-white/5 hover:bg-white/10 transition-colors border border-transparent hover:border-white/10">
                      <div className="flex items-center gap-3">
                        <div className="h-6 w-6 rounded bg-primary flex items-center justify-center text-primary-foreground font-bold font-mono text-xs shadow-[0_0_5px_rgba(255,255,255,0.3)]">
                          {white.number}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-mono text-muted-foreground uppercase">{new Date(white.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric'})}</span>
                          <span className="text-xs font-mono font-bold">{new Date(white.createdAt).toLocaleTimeString()}</span>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[9px] font-mono uppercase bg-black/20 text-muted-foreground border-border">
                        ID: {white.id}
                      </Badge>
                    </div>
                  ))}
                  {!whites?.length && (
                    <div className="h-full w-full flex items-center justify-center p-8">
                      <p className="text-xs text-muted-foreground font-mono">NO WHITES RECORDED</p>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
          
        </div>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: hsl(var(--border));
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: hsl(var(--muted-foreground));
        }
      `}</style>
    </div>
  );
}
