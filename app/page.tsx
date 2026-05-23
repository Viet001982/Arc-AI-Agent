'use client';

import { useEffect, useMemo, useState } from 'react';

const stepItems = [
  { label: 'Connect Wallet', index: '01' },
  { label: 'AI Command', index: '02' },
  { label: 'Analyze & Preview', index: '03' },
  { label: 'Sign Transaction', index: '04' },
  { label: 'Result', index: '05' },
];

const WalletIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
    <path d="M3 7.5h18v9H3z" />
    <path d="M3 9.75h18" />
    <path d="M7.5 12h2.25" />
  </svg>
);

const MessageIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="M4 4h16v12H7l-3 3z" />
  </svg>
);

const SendIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="M4 12l16-8-4 8 4 8z" />
  </svg>
);

function parseHexToBigInt(hex: string | null | undefined) {
  if (typeof hex !== 'string' || !/^0x[0-9a-fA-F]+$/.test(hex)) {
    return 0n;
  }
  return BigInt(hex);
}

function formatAmount(value: bigint) {
  const whole = value / 10n ** 18n;
  const fraction = value % 10n ** 18n;
  const fractionString = fraction.toString().padStart(18, '0').slice(0, 6);
  return `${whole.toString()}.${fractionString}`;
}

const ARC_TESTNET_CHAIN_ID = '0x4cef52';
const ARC_TESTNET_PARAMS = {
  chainId: ARC_TESTNET_CHAIN_ID,
  chainName: 'Arc Testnet',
  nativeCurrency: {
    name: 'Testnet ARC',
    symbol: 'tARC',
    decimals: 18,
  },
  rpcUrls: ['https://rpc.testnet.arc.network'],
  blockExplorerUrls: ['https://testnet.arcscan.app'],
};

async function switchToArcTestnet(ethereum: any) {
  await ethereum.request({
    method: 'wallet_switchEthereumChain',
    params: [{ chainId: ARC_TESTNET_CHAIN_ID }],
  });
}

async function addArcTestnetChain(ethereum: any) {
  await ethereum.request({
    method: 'wallet_addEthereumChain',
    params: [ARC_TESTNET_PARAMS],
  });
}

async function ensureArcTestnet(ethereum: any, setWalletMessage: (msg: string) => void) {
  try {
    const chain = await ethereum.request({ method: 'eth_chainId' });
    if (chain === ARC_TESTNET_CHAIN_ID) {
      setWalletMessage('Already on Arctestnet.');
      return true;
    }

    try {
      await switchToArcTestnet(ethereum);
    } catch (switchError: any) {
      if (switchError?.code === 4902 || String(switchError?.message).includes('Unrecognized chain') || String(switchError?.message).includes('chain has not been added')) {
        await addArcTestnetChain(ethereum);
        try {
          await switchToArcTestnet(ethereum);
        } catch {
          // continue and check chain below
        }
      } else {
        setWalletMessage('Unable to switch to Arctestnet. Please check your wallet.');
        return false;
      }
    }

    const updatedChain = await ethereum.request({ method: 'eth_chainId' });
    if (updatedChain === ARC_TESTNET_CHAIN_ID) {
      setWalletMessage('Switched to Arctestnet.');
      return true;
    }

    setWalletMessage(`Unable to switch to Arctestnet. Current chain: ${updatedChain}`);
    return false;
  } catch (error: any) {
    setWalletMessage('Unable to determine current network. Please try again.');
    return false;
  }
}

function isValidEthereumAddress(address: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

function amountToWeiHex(amount: number) {
  const whole = Math.trunc(amount);
  const fractional = Math.round((amount - whole) * 1e18);
  const wei = BigInt(whole) * 10n ** 18n + BigInt(fractional);
  return `0x${wei.toString(16)}`;
}

const EURC_TOKEN_ADDRESS = '0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a';
const ERC20_BALANCE_OF_SIG = '70a08231';
const ERC20_DECIMALS_SIG = '313ce567';
const ERC20_TRANSFER_SIG = 'a9059cbb';

function encodeBalanceOf(address: string) {
  return `0x${ERC20_BALANCE_OF_SIG}${address.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`;
}

function encodeDecimals() {
  return `0x${ERC20_DECIMALS_SIG}`;
}

function encodeTransfer(to: string, amountHex: string) {
  return `0x${ERC20_TRANSFER_SIG}${to.toLowerCase().replace(/^0x/, '').padStart(64, '0')}${amountHex.replace(/^0x/, '').padStart(64, '0')}`;
}

async function ethCall(ethereum: any, to: string, data: string) {
  return ethereum.request({ method: 'eth_call', params: [{ to, data }, 'latest'] });
}

async function fetchERC20Decimals(ethereum: any, tokenAddress: string) {
  try {
    const result = await ethCall(ethereum, tokenAddress, encodeDecimals());
    return Number(parseHexToBigInt(result));
  } catch {
    return 18;
  }
}

function formatTokenAmount(value: bigint, decimals: number) {
  const divisor = 10n ** BigInt(decimals);
  const whole = value / divisor;
  const fraction = value % divisor;
  const fractionString = fraction.toString().padStart(decimals, '0').slice(0, 6);
  return `${whole.toString()}.${fractionString}`;
}

function amountToTokenUnitsHex(amount: number, decimals: number) {
  const whole = BigInt(Math.trunc(amount));
  const fraction = Math.round((amount - Math.trunc(amount)) * 10 ** decimals);
  const wei = whole * 10n ** BigInt(decimals) + BigInt(fraction);
  return `0x${wei.toString(16)}`;
}

async function fetchERC20Balance(ethereum: any, tokenAddress: string, accountAddress: string) {
  const data = encodeBalanceOf(accountAddress);
  const rawBalance = await ethCall(ethereum, tokenAddress, data);
  const balanceHex = typeof rawBalance === 'string' && /^0x[0-9a-fA-F]+$/.test(rawBalance) ? rawBalance : '0x0';
  const decimals = await fetchERC20Decimals(ethereum, tokenAddress);
  return {
    balanceHex,
    decimals,
  };
}

function parseArcCommand(command: string) {
  const normalized = command.trim().toLowerCase();

  const transferPatterns = [
    { regex: /(?:chuyển|transfer|send)\s+([0-9.,]+)\s*(usdc|eurc|arc)?\s*(?:đến|to)\s+(0x[a-f0-9]{40})/i, amountIndex: 1, tokenIndex: 2, toIndex: 3 },
    { regex: /(?:chuyển|transfer|send)\s+(usdc|eurc|arc)\s*([0-9.,]+)\s*(?:đến|to)\s+(0x[a-f0-9]{40})/i, amountIndex: 2, tokenIndex: 1, toIndex: 3 },
  ];

  for (const pattern of transferPatterns) {
    const match = normalized.match(pattern.regex);
    if (match) {
      const amount = parseFloat(match[pattern.amountIndex].replace(',', '.'));
      const to = match[pattern.toIndex];
      const token = match[pattern.tokenIndex] ? match[pattern.tokenIndex].toUpperCase() : 'USDC';
      if (Number.isNaN(amount) || amount <= 0 || !isValidEthereumAddress(to)) {
        return null;
      }
      return {
        action: 'transfer' as const,
        to,
        amount,
        token: token === 'EURC' ? 'EURC' : 'USDC',
        memo: `Transfer ${token.toUpperCase()} per user command`,
      };
    }
  }

  const balancePattern = /(?:kiểm tra số dư|check (?:my )?balance|balance|số dư)/i;
  if (balancePattern.test(normalized)) {
    return {
      action: 'balance' as const,
    };
  }

  const txnPattern = /(?:check\s+(?:txn|tx|transaction|transaction status)|transaction status|status of transaction|kiểm tra\s+(?:txn|transaction|giao dịch))\s*[:]?\s*(0x[a-f0-9]{40})/i;
  const txnMatch = normalized.match(txnPattern);
  if (txnMatch) {
    return {
      action: 'txn' as const,
      hash: txnMatch[1],
    };
  }

  return null;
}

export default function Home() {
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<string | null>(null);
  const [balance, setBalance] = useState('0.000000');
  const [eurcBalance, setEurcBalance] = useState('0.000000');
  const [walletMessage, setWalletMessage] = useState('Please connect your wallet to get started.');
  const [command, setCommand] = useState('');
  const [preview, setPreview] = useState({
    from: '',
    to: '',
    amount: '0.000000',
    token: 'USDC',
    fee: '0.002100',
    total: '0.000000',
    remaining: '0.000000',
    txHash: '',
  });
  const [transactionMessage, setTransactionMessage] = useState('No transaction yet.');
  const [commandAction, setCommandAction] = useState<'transfer' | 'balance' | 'txn' | null>(null);

  const walletConnected = Boolean(account);
  const providerAvailable = typeof window !== 'undefined' && (window as any).ethereum;

  const networkName = useMemo(() => {
    if (!chainId) {
      return 'Arctestnet';
    }
    switch (chainId) {
      case '0x1':
        return 'Ethereum Mainnet';
      case '0x5':
        return 'Goerli';
      case '0x13b2':
        return 'Arc Mainnet';
      case ARC_TESTNET_CHAIN_ID:
        return 'Arctestnet';
      case '0x7a69':
        return 'Localhost';
      default:
        return `Chain ${chainId}`;
    }
  }, [chainId]);

  const activeStep = useMemo(() => {
    if (preview.txHash) {
      return 4;
    }
    if (commandAction === 'transfer' && preview.to) {
      return 3;
    }
    if (commandAction && commandAction !== 'transfer' && transactionMessage) {
      return 4;
    }
    if (commandAction) {
      return 2;
    }
    return walletConnected ? 1 : 0;
  }, [walletConnected, commandAction, preview.to, preview.txHash, transactionMessage]);

  const signEnabled = commandAction === 'transfer' && !!preview.to && walletConnected;

  useEffect(() => {
    if (!providerAvailable) {
      setWalletMessage('Ethereum wallet not found. Please install or enable MetaMask.');
      return;
    }

    const ethereum = (window as any).ethereum;

    const handleAccountsChanged = async (accounts: string[]) => {
      if (accounts.length === 0) {
        setAccount(null);
        setWalletMessage('Wallet not connected.');
        return;
      }
      setAccount(accounts[0]);
      setWalletMessage('Wallet connected.');
      const balanceHex = await ethereum.request({ method: 'eth_getBalance', params: [accounts[0], 'latest'] });
      setBalance(formatAmount(parseHexToBigInt(balanceHex)));
      const eurc = await fetchERC20Balance(ethereum, EURC_TOKEN_ADDRESS, accounts[0]);
      setEurcBalance(formatTokenAmount(parseHexToBigInt(eurc.balanceHex), eurc.decimals));
    };

    const handleChainChanged = (chain: string) => {
      setChainId(chain);
    };

    ethereum.request({ method: 'eth_accounts' }).then((accounts: string[]) => {
      if (accounts.length > 0) {
        handleAccountsChanged(accounts);
      }
    });

    ethereum.request({ method: 'eth_chainId' }).then((chain: string) => {
      setChainId(chain);
    });

    ethereum.on('accountsChanged', handleAccountsChanged);
    ethereum.on('chainChanged', handleChainChanged);

    return () => {
      if (ethereum.removeListener) {
        ethereum.removeListener('accountsChanged', handleAccountsChanged);
        ethereum.removeListener('chainChanged', handleChainChanged);
      }
    };
  }, [providerAvailable]);

  const disconnectWallet = () => {
    setAccount(null);
    setChainId(null);
    setBalance('0.000000');
    setEurcBalance('0.000000');
    setWalletMessage('Wallet disconnected.');
    setCommand('');
    setPreview({ from: '', to: '', amount: '0.000000', fee: '0.002100', total: '0.000000', remaining: '0.000000', txHash: '' });
    setTransactionMessage('No transactions yet.');
  };

  const connectWallet = async () => {
    if (!providerAvailable) {
      setWalletMessage('Ethereum wallet not found.');
      return;
    }

    try {
      const ethereum = (window as any).ethereum;
      const accounts: string[] = await ethereum.request({ method: 'eth_requestAccounts' });
      if (accounts.length === 0) {
        setWalletMessage('No account selected.');
        return;
      }

      const accountAddress = accounts[0];
      setAccount(accountAddress);
      setWalletMessage('Wallet connected. Checking network...');

      const switched = await ensureArcTestnet(ethereum, setWalletMessage);
      const currentChain = await ethereum.request({ method: 'eth_chainId' });
      setChainId(currentChain);

      if (!switched) {
        setWalletMessage(`Current network is not Arctestnet: ${currentChain}. Please switch to Arctestnet.`);
      }

      const balanceHex = await ethereum.request({ method: 'eth_getBalance', params: [accountAddress, 'latest'] });
      setBalance(formatAmount(parseHexToBigInt(balanceHex)));
      const eurc = await fetchERC20Balance(ethereum, EURC_TOKEN_ADDRESS, accountAddress);
      setEurcBalance(formatTokenAmount(parseHexToBigInt(eurc.balanceHex), eurc.decimals));
    } catch (error: any) {
      setWalletMessage(error?.message ? `Connection cancelled or failed: ${error.message}` : 'Connection cancelled or failed.');
    }
  };

  const handleExecuteCommand = async () => {
    const parsed = parseArcCommand(command);
    if (!parsed) {
      setTransactionMessage('Command not recognized. Try: transfer 0.5 USDC to 0x..., check balance, or check txn 0x...');
      setCommandAction(null);
      return;
    }

    const ethereum = (window as any).ethereum;
    setCommandAction(parsed.action);

    if (parsed.action === 'balance') {
      if (!walletConnected) {
        setTransactionMessage('Connect your wallet first to check balance.');
        return;
      }
      if (!providerAvailable) {
        setTransactionMessage('Ethereum provider not available.');
        return;
      }
      try {
        if (!account) {
          setTransactionMessage('Unable to check balance: no account found.');
          return;
        }
        const balanceHex = await ethereum.request({ method: 'eth_getBalance', params: [account, 'latest'] });
        const currentBalance = formatAmount(parseHexToBigInt(balanceHex));
        setBalance(currentBalance);
        const eurc = await fetchERC20Balance(ethereum, EURC_TOKEN_ADDRESS, account);
        const currentEurcBalance = formatTokenAmount(parseHexToBigInt(eurc.balanceHex), eurc.decimals);
        setEurcBalance(currentEurcBalance);
        setTransactionMessage(`Current balance on Arctestnet: ${currentBalance} USDC, ${currentEurcBalance} EURC`);
        setPreview(prev => ({ ...prev, from: account, to: '', amount: '0.000000', fee: '0.002100', total: '0.000000', remaining: '0.000000', txHash: '' }));
      } catch (error: any) {
        setTransactionMessage(`Unable to fetch balance: ${error?.message ?? 'unknown error'}`);
      }
      return;
    }

    if (parsed.action === 'txn') {
      if (!providerAvailable) {
        setTransactionMessage('Ethereum provider not available.');
        return;
      }
      try {
        const receipt = await ethereum.request({ method: 'eth_getTransactionReceipt', params: [parsed.hash] });
        if (!receipt) {
          setTransactionMessage(`Transaction not found or pending. Check on ArcScan: https://testnet.arcscan.app/tx/${parsed.hash}`);
          return;
        }

        const status = receipt.status === '0x1' ? 'Confirmed' : 'Failed';
        const blockNumber = receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : 'unknown';
        setTransactionMessage(`${status} on Arctestnet at block ${blockNumber}. ArcScan: https://testnet.arcscan.app/tx/${parsed.hash}`);
      } catch (error: any) {
        setTransactionMessage(`Unable to fetch transaction status: ${error?.message ?? 'unknown error'}`);
      }
      return;
    }

    const fee = 0.0021;
    const amountNumber = parsed.amount;
    const token = parsed.token ?? 'USDC';
    const total = token === 'EURC' ? amountNumber : amountNumber + fee;
    const remaining = token === 'EURC'
      ? Math.max(parseFloat(eurcBalance) - amountNumber, 0)
      : Math.max(parseFloat(balance) - total, 0);

    setPreview({
      from: account ?? 'Wallet not connected',
      to: parsed.to,
      amount: amountNumber.toFixed(6),
      token,
      fee: fee.toFixed(6),
      total: total.toFixed(6),
      remaining: remaining.toFixed(6),
      txHash: '',
    });
    setTransactionMessage(`Transfer ${parsed.token ?? 'USDC'} command parsed. Please review and sign the transaction.`);
  };

  const handleSignAndSend = async () => {
    if (!walletConnected) {
      setTransactionMessage('Please connect your wallet before signing.');
      return;
    }
    if (commandAction !== 'transfer' || !preview.to) {
      setTransactionMessage('No transfer command selected. Use a transfer command first.');
      return;
    }
    if (!providerAvailable) {
      setTransactionMessage('Ethereum provider not available.');
      return;
    }

    try {
      const ethereum = (window as any).ethereum;
      let txHash: string;
      if (preview.token === 'EURC') {
        const decimals = await fetchERC20Decimals(ethereum, EURC_TOKEN_ADDRESS);
        const amountHex = amountToTokenUnitsHex(parseFloat(preview.amount), decimals);
        txHash = await ethereum.request({
          method: 'eth_sendTransaction',
          params: [
            {
              from: account,
              to: EURC_TOKEN_ADDRESS,
              data: encodeTransfer(preview.to, amountHex),
            },
          ],
        });
      } else {
        txHash = await ethereum.request({
          method: 'eth_sendTransaction',
          params: [
            {
              from: account,
              to: preview.to,
              value: amountToWeiHex(parseFloat(preview.amount)),
            },
          ],
        });
      }
      setPreview(prev => ({ ...prev, txHash }));
      setTransactionMessage(`Transaction sent: ${txHash}. View on ArcScan: https://testnet.arcscan.app/tx/${txHash}`);
    } catch (error: any) {
      setTransactionMessage(error?.message ? `Send failed: ${error.message}` : 'Send failed.');
    }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(115,72,255,0.24),_transparent_28%),linear-gradient(180deg,#08101f_0%,#05090f_100%)] text-slate-100 sm:px-6 lg:px-10 py-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col gap-6 pb-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-slate-700 bg-slate-950/80">
              <svg viewBox="0 0 64 64" className="h-14 w-14" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="arcLogoGradient" x1="0%" y1="10%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#f8fafc" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                </defs>
                <path
                  d="M16 44C16 44 24 16 32 16C40 16 48 44 48 44C48 44 44 42 40 42C36 42 32 34 32 28C32 34 28 42 24 42C20 42 16 44 16 44Z"
                  fill="url(#arcLogoGradient)"
                  stroke="#f8fafc"
                  strokeOpacity="0.25"
                  strokeWidth="2"
                />
              </svg>
              <span className="sr-only">Arc logo</span>
            </div>
            <div>
              <p className="text-lg font-semibold text-white">Arc Testnet</p>
            </div>
          </div>
          <div className="inline-flex items-center gap-3 rounded-full border border-slate-700 bg-slate-950/80 px-4 py-2 text-sm text-slate-200 shadow-soft">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400" /> Testnet
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-5">
          {stepItems.map((step, index) => {
            const isActive = index === activeStep;
            const isCompleted = index < activeStep;
            return (
              <div
                key={step.index}
                className={`rounded-3xl border px-4 py-4 text-sm sm:col-span-1 ${isActive ? 'border-violet-400 bg-violet-400/10 text-white shadow-soft' : isCompleted ? 'border-slate-600 bg-slate-950/80 text-slate-300' : 'border-slate-800 bg-slate-950/70 text-slate-400'}`}
              >
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">{step.index}</p>
                <p className="mt-2 font-medium">{step.label}</p>
              </div>
            );
          })}
        </section>

        <div className="mt-8 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <section className="rounded-[32px] border border-slate-800/90 bg-slate-950/80 p-6 shadow-soft">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm uppercase tracking-[0.32em] text-slate-400">Connect Wallet</p>
                  <h2 className="mt-3 text-xl font-semibold text-white">MetaMask / Arc Testnet</h2>
                </div>
              </div>
              <div className="mt-6 rounded-[28px] border border-slate-800/90 bg-slate-900/90 p-5 text-sm text-slate-300 shadow-inner">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-slate-500">Account</p>
                    <p className="mt-2 text-sm text-white">{account ?? 'Not connected'}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-slate-500">Network</p>
                    <p className="mt-2 text-sm text-white">{networkName}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-slate-500">USDC balance</p>
                    <p className="mt-2 text-sm text-emerald-300">{balance} USDC</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-slate-500">EURC balance</p>
                    <p className="mt-2 text-sm text-emerald-300">{eurcBalance} EURC</p>
                  </div>
                </div>
                <p className="mt-4 text-sm text-slate-400">{walletMessage}</p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <button
                    onClick={connectWallet}
                    className="w-full rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-4 text-sm font-semibold text-white transition hover:opacity-95"
                  >
                    {walletConnected ? 'Update Wallet' : 'Connect Wallet'}
                  </button>
                  {walletConnected ? (
                    <button
                      onClick={disconnectWallet}
                      className="w-full rounded-2xl border border-slate-700 bg-slate-950/80 px-5 py-4 text-sm font-semibold text-slate-200 transition hover:border-slate-500"
                    >
                      Disconnect
                    </button>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="rounded-[32px] border border-slate-800/90 bg-slate-950/80 p-6 shadow-soft">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm uppercase tracking-[0.32em] text-slate-400">AI Agent</p>
                  <h2 className="mt-3 text-xl font-semibold text-white">Claude NLP</h2>
                </div>
                <div className="rounded-full bg-slate-900/90 px-3 py-1 text-xs uppercase tracking-[0.3em] text-slate-300">Live</div>
              </div>

              <div className="mt-6 flex min-h-[320px] flex-col gap-4 rounded-[28px] bg-slate-900/90 p-4 text-sm text-slate-200 shadow-inner">
                <div className="rounded-3xl bg-slate-950/90 p-4 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
                  <p className="text-sm text-slate-300">Use natural language: transfer 0.5 USDC to 0x..., transfer 1 EURC to 0x..., check balance, or check txn 0x...</p>
                </div>
                <div className="self-end rounded-3xl bg-violet-500/10 p-4 text-slate-100">
                  <p className="font-medium">{transactionMessage}</p>
                </div>
                <div className="mt-auto rounded-3xl border border-slate-800 bg-slate-950/90 p-4">
                  <div className="flex items-center gap-2 text-sm text-slate-400">
                    <MessageIcon />
                    <span>Enter AI command...</span>
                  </div>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <input
                      value={command}
                      onChange={(event) => setCommand(event.target.value)}
                      type="text"
                      placeholder="transfer 0.5 USDC to 0x..., transfer 1 EURC to 0x..., check balance"
                      className="w-full rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-white outline-none ring-0 transition focus:border-violet-400"
                    />
                    <button onClick={handleExecuteCommand} className="flex h-12 items-center justify-center rounded-2xl bg-violet-500 px-6 text-white transition hover:bg-violet-400">
                      <SendIcon />
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <section className="rounded-[32px] border border-slate-800/90 bg-slate-950/80 p-6 shadow-soft">
            <div className="flex items-start justify-between gap-4">
              <div>
                    <p className="text-sm uppercase tracking-[0.32em] text-slate-400">Transaction Preview</p>
                    <h2 className="mt-3 text-xl font-semibold text-white">Transaction Preview</h2>
                  </div>
                  <div className="rounded-full bg-slate-900/90 px-3 py-1 text-xs uppercase tracking-[0.3em] text-slate-300">Design</div>
                </div>
            <div className="mt-6 space-y-4 rounded-[28px] border border-slate-800/90 bg-slate-900/90 p-5">
              <div className="grid gap-3 rounded-3xl border border-slate-800/90 bg-slate-950/80 p-4">
                <div className="flex items-center justify-between text-sm text-slate-400">
                  <span>From</span>
                  <span className="font-medium text-slate-100">{preview.from || 'No data'}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-slate-400">
                  <span>To</span>
                  <span className="font-medium text-slate-100">{preview.to || 'No data'}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-slate-400">
                  <span>Amount</span>
                  <span className="font-medium text-emerald-300">{preview.amount} {preview.token}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-slate-400">
                  <span>Gas fee</span>
                  <span className="font-medium text-amber-300">{preview.fee} USDC</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-sm text-slate-200">
                  <span>Total</span>
                  <span className="font-semibold">{preview.total} {preview.token}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-slate-400">
                  <span>Remaining Balance</span>
                  <span className="font-medium text-emerald-300">{preview.remaining} {preview.token}</span>
                </div>
                {preview.txHash ? (
                  <div className="flex items-center justify-between text-sm text-slate-400">
                    <span>Transaction Hash</span>
                    <span className="font-medium text-white break-all">{preview.txHash}</span>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  onClick={() => {
                    setCommand('');
                    setPreview({ from: '', to: '', amount: '0.000000', fee: '0.002100', total: '0.000000', remaining: '0.000000', txHash: '' });
                    setCommandAction(null);
                    setTransactionMessage('Preview has been reset.');
                  }}
                  className="rounded-2xl border border-slate-700 bg-slate-950/80 px-5 py-4 text-sm text-slate-300 transition hover:border-slate-500"
                >
                  Reject
                </button>
                <button
                  onClick={handleSignAndSend}
                  disabled={!signEnabled}
                  className={`rounded-2xl px-5 py-4 text-sm font-semibold text-white transition ${signEnabled ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:opacity-95' : 'bg-slate-700 cursor-not-allowed opacity-70'}`}
                >
                  Sign & Send
                </button>
              </div>
            </div>
          </section>

          <section className="mt-6 rounded-[32px] border border-slate-800/90 bg-slate-950/80 p-6 shadow-soft">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-[0.32em] text-slate-400">Result</p>
                <h2 className="mt-3 text-xl font-semibold text-white">Execution Result</h2>
              </div>
              <div className="rounded-full bg-slate-900/90 px-3 py-1 text-xs uppercase tracking-[0.3em] text-slate-300">Status</div>
            </div>
            <div className="mt-6 rounded-[28px] border border-slate-800/90 bg-slate-900/90 p-5 text-sm text-slate-300">
              <p className="text-sm text-slate-300">{transactionMessage}</p>
              {preview.txHash ? (
                <a
                  href={`https://testnet.arcscan.app/tx/${preview.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-block text-sm text-violet-300 hover:text-violet-200"
                >
                  View transaction on ArcScan
                </a>
              ) : null}
            </div>
          </section>
        </div>

        <section className="mt-8 rounded-[32px] border border-slate-800/90 bg-slate-950/70 p-5 shadow-soft">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-400">
            <span>Tech stack:</span>
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">Next.js / React</span>
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">EIP-1193</span>
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">Local command parser</span>
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">ARC RPC</span>
          </div>
        </section>
      </div>
    </main>
  );
}
