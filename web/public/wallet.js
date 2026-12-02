// Keep wallet mode locked on account/network changes. Never fall back to local signing.
export function walletController(api, update) {
  let provider;
  let injected;
  let version = 0;
  let state = sessionStorage.getItem("wallet") ? { roles: [], message: "Hubungkan ulang MetaMask." } : null;
  window.addEventListener("eip6963:announceProvider", ({ detail }) => {
    if (detail?.info?.rdns === "io.metamask") injected = detail.provider;
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  function lock(message) {
    version++;
    state = { roles: [], message };
    update();
  }
  function changed() {
    if (state) lock("Akun atau jaringan berubah. Hubungkan ulang MetaMask.");
  }
  const rpc = (method, ...params) => provider.request({ method, params });

  async function check(config, address) {
    const chain = await rpc("eth_chainId");
    const [account] = await rpc("eth_accounts");
    if (Number(chain) !== config.chainId || account?.toLowerCase() !== address.toLowerCase())
      throw new Error("Periksa jaringan dan akun MetaMask.");
    const genesis = await rpc("eth_getBlockByNumber", "0x0", false);
    if (genesis?.hash !== config.genesisHash) throw new Error("Genesis berbeda. Periksa URL RPC Besu.");
  }

  return {
    get state() {
      return state;
    },
    local() {
      version++;
      sessionStorage.removeItem("wallet");
      state = null;
      update();
    },
    async connect() {
      sessionStorage.setItem("wallet", "1");
      lock("Menunggu MetaMask…");
      try {
        if (!provider) {
          provider =
            injected ??
            (window.ethereum?.isMetaMask && !window.ethereum?.isBraveWallet ? window.ethereum : null);
          if (!provider) throw new Error("Aktifkan ekstensi MetaMask di browser, lalu muat ulang.");
          for (const event of ["accountsChanged", "chainChanged", "disconnect"]) provider.on(event, changed);
        }
        const config = await api("/api/deployment");
        const chainId = "0x" + config.chainId.toString(16);
        await rpc("eth_requestAccounts");
        if (Number(await rpc("eth_chainId")) !== config.chainId) {
          try {
            await rpc("wallet_switchEthereumChain", { chainId });
          } catch (error) {
            if (error.code !== 4902) throw error;
            await rpc("wallet_addEthereumChain", {
              chainId,
              chainName: "ChainWaste Besu lokal",
              rpcUrls: [config.rpcUrl],
              nativeCurrency: { name: "Ether lokal", symbol: "ETH", decimals: 18 },
            });
            await rpc("wallet_switchEthereumChain", { chainId });
          }
        }
        const token = version;
        const [address] = await rpc("eth_accounts");
        if (!address) throw new Error("Pilih akun di MetaMask.");
        await check(config, address);
        const roles = await api("/api/wallet/roles", { from: address });
        if (version !== token) throw new Error("Hubungkan ulang setelah pergantian akun.");
        state = { address, roles, config };
        update();
      } catch (error) {
        lock(error.code === 4001 ? "Permintaan dibatalkan." : error.message);
      }
    },
    async send(active, action, payload, feedback) {
      if (!active.address || !active.roles.includes(payload.role)) throw new Error("Peran belum terdaftar.");
      const tx = await api("/api/wallet/prepare/" + action, { ...payload, from: active.address });
      await check(active.config, active.address);
      if (
        active !== state ||
        Number(tx.chainId) !== active.config.chainId ||
        tx.to.toLowerCase() !== active.config.contracts.ChainWasteRegistry.toLowerCase() ||
        tx.from.toLowerCase() !== active.address.toLowerCase() ||
        tx.value !== "0x0"
      )
        throw new Error("Akun, jaringan atau kontrak berubah. Hubungkan ulang.");
      feedback("Periksa tujuan dan konfirmasikan transaksi di MetaMask.");
      const hash = await rpc("eth_sendTransaction", tx);
      feedback("Menunggu konfirmasi Besu · " + hash);
      try {
        for (let attempt = 0; attempt < 40; attempt++) {
          const receipt = await api("/api/wallet/receipt", { hash, from: tx.from, data: tx.data });
          if (receipt) return receipt;
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        throw new Error("Konfirmasi belum tersedia.");
      } catch (error) {
        throw new Error(error.message + " Periksa transaksi sebelum mengulang · " + hash);
      }
    },
  };
}
