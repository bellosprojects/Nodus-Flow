interface DynamicNode {
    nodeId: string;
    userId: string;
    value: string;
};

class DynamicsManager {

    // Expr -> result
    private resultsCache: Map<string, string> = new Map();

    // nodeId -> DynamicNode
    private byNodeId: Map<string, DynamicNode> = new Map();

    // userId -> DynamicNode
    private byUserId: Map<string, DynamicNode> = new Map();

    canAssignId(userId: string, excludingNodeId: string) : boolean {
        if(!userId) return true;
        const existing = this.byUserId.get(userId);
        return !existing || existing.nodeId === excludingNodeId;
    }

    register(nodeId: string, userId: string | undefined | null, title: string): void {
        this.deleteId(nodeId);
        if(!userId) return;

        const existing = this.byUserId.get(userId);
        if(existing && existing.nodeId !== nodeId) {
            console.warn(`[dynamics] id "${userId}" ya usado por ${existing.nodeId}, se ignora ${nodeId}`);
            return;
        }

        const dn: DynamicNode = { nodeId, userId, value: title || ""};
        this.byNodeId.set(nodeId, dn);
        this.byUserId.set(userId, dn);
        this.resultsCache.clear();
    }

    changedText(nodeId: string, title: string) : void {
        const dn = this.byNodeId.get(nodeId);
        if(!dn) return;

        dn.value = title || "";

        this.resultsCache.clear();
    }

    getValue(exprKey: string) : string {

        if (!exprKey) return "";

        exprKey = exprKey.trim();

        const dn = this.byUserId.get(exprKey);

        if (dn) return dn.value.trim();

        const cachedResult = this.resultsCache.get(exprKey);

        if (cachedResult !== undefined) return cachedResult.trim();

        // Proximo ... evaluarlo
        // return evaluate(exprKey, registeredIds).trim();

        return exprKey;
        // Callback directo
    }

    deleteId(nodeId: string): void {
        const dn = this.byNodeId.get(nodeId);
        if(!dn) return;

        if(this.byUserId.get(dn.userId) === dn) {
            this.byUserId.delete(dn.userId);
        }
        this.byNodeId.delete(nodeId);
        this.resultsCache.clear();
    }

};

export const dynamicsManager = new DynamicsManager();