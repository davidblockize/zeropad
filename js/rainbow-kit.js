/**
 * Rainbow Kit Vanilla JavaScript Integration
 * Provides Rainbow Kit-like functionality for vanilla JS projects
 * Fixed version with proper modal state management and error handling
 */

class RainbowKitVanilla {
    constructor(config = {}) {
        this.config = {
            projectId: config.projectId || '7f42df324365dc2204b43902ba44a9bd',
            chains: config.chains || [
                { id: 1, name: 'Ethereum', network: 'ethereum', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 } },
                { id: 137, name: 'Polygon', network: 'polygon', nativeCurrency: { name: 'MATIC', symbol: 'MATIC', decimals: 18 } },
                { id: 56, name: 'BNB Smart Chain', network: 'bsc', nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 } },
                { id: 42161, name: 'Arbitrum One', network: 'arbitrum', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 } },
                { id: 10, name: 'Optimism', network: 'optimism', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 } }
            ],
            walletConnectOptions: config.walletConnectOptions || {},
            ...config
        };

        this.state = {
            isConnected: false,
            isConnecting: false,
            isDisconnecting: false,
            account: null,
            chain: null,
            connector: null,
            error: null,
            modalOpen: false,
            lastConnectionAttempt: 0,
            connectionTimeout: null
        };

        this.listeners = {
            connect: [],
            disconnect: [],
            accountChanged: [],
            chainChanged: [],
            error: [],
            modalClosed: [],
            signatureRequested: [],
            signatureCompleted: []
        };

        this.walletConnectService = null;
        
        this.init();
    }

    init() {
        if (typeof WalletConnectService !== 'undefined') {
            this.walletConnectService = new WalletConnectService({
                projectId: this.config.projectId,
                metadata: {
                    name: 'ZeroPad',
                    description: 'ZeroPad Platform with Rainbow Kit',
                    url: 'https://zeropad.meme',
                    icons: ['https://zeropad.meme/icon.png']
                },
                ...this.config.walletConnectOptions
            });

            this.setupWalletConnectListeners();
            this.setupModalWatchers();
            this.setupGlobalEventListeners();
        } else {
            console.error('WalletConnectService not found. Make sure wallet-connect-service.js is loaded.');
        }
    }

    setupWalletConnectListeners() {
        if (!this.walletConnectService) return;

        this.walletConnectService.on('connected', async (data) => {
            this.resetConnectionState();
            this.state.isConnected = true;
            this.state.account = {
                address: data.address,
                connector: 'walletconnect'
            };
            this.state.chain = this.getChainById(data.chainId || 1);
            
            this.emit('connect', this.state.account);
            this.updateUI();
            
            this.handlePostConnection();
        });

        this.walletConnectService.on('disconnected', () => {
            this.resetConnectionState();
            this.emit('disconnect');
            this.updateUI();
        });

        this.walletConnectService.on('accountChanged', async (account) => {
            if (account.address) {
                this.state.account = {
                    address: account.address,
                    connector: 'walletconnect'
                };
                this.emit('accountChanged', this.state.account);
            } else {
                this.state.account = null;
                this.emit('disconnect');
            }
            this.updateUI();
        });

        this.walletConnectService.on('chainChanged', (chain) => {
            this.state.chain = this.getChainById(chain.chainId);
            this.emit('chainChanged', this.state.chain);
            this.updateUI();
        });

        this.walletConnectService.on('modalClosed', () => {
            this.handleModalClosed();
        });

        this.walletConnectService.on('signatureRequested', (data) => {
            this.emit('signatureRequested', data);
        });

        this.walletConnectService.on('signatureCompleted', (data) => {
            this.emit('signatureCompleted', data);
            this.handleSignatureCompleted(data);
        });

        this.walletConnectService.on('signatureRejected', (error) => {
            this.handleSignatureRejected(error);
        });
    }

    setupModalWatchers() {
        let modalCheckInterval;
        
        const startModalWatcher = () => {
            if (modalCheckInterval) {
                clearInterval(modalCheckInterval);
            }
            
            modalCheckInterval = setInterval(() => {
                const modal = document.querySelector('[data-testid="w3m-modal"]');
                if (modal) {
                    const isVisible = modal.style.display !== 'none' && 
                                    !modal.classList.contains('w3m-hidden') &&
                                    modal.offsetParent !== null;
                    
                    if (isVisible && !this.state.modalOpen) {
                        this.state.modalOpen = true;
                    } else if (!isVisible && this.state.modalOpen) {
                        this.state.modalOpen = false;
                        this.handleModalClosed();
                    }
                } else {
                    if (this.state.modalOpen) {
                        this.state.modalOpen = false;
                        this.handleModalClosed();
                    }
                }
            }, 100);
        };

        const stopModalWatcher = () => {
            if (modalCheckInterval) {
                clearInterval(modalCheckInterval);
                modalCheckInterval = null;
            }
        };

        this.on('connect', () => stopModalWatcher());
        this.on('disconnect', () => stopModalWatcher());
        
        // Store watcher functions for external use
        this.startModalWatcher = startModalWatcher;
        this.stopModalWatcher = stopModalWatcher;
    }

    setupGlobalEventListeners() {
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.state.isConnecting) {
                setTimeout(() => {
                    const modal = document.querySelector('[data-testid="w3m-modal"]');
                    if (!modal || modal.style.display === 'none' || modal.classList.contains('w3m-hidden') || modal.offsetParent === null) {
                        this.handleModalClosed();
                    }
                }, 200);
            }
        });

        document.addEventListener('click', (e) => {
            if (this.state.isConnecting) {
                const isModalClick = e.target.closest('[data-testid="w3m-modal"]');
                if (!isModalClick) {
                    setTimeout(() => {
                        const modal = document.querySelector('[data-testid="w3m-modal"]');
                        if (!modal || modal.style.display === 'none' || modal.classList.contains('w3m-hidden') || modal.offsetParent === null) {
                            //console.log('RainbowKit: Modal closed by outside click, resetting state');
                            this.handleModalClosed();
                        }
                    }, 300);
                }
            }
        });
    }

    resetConnectionState() {
        this.state.isConnecting = false;
        this.state.isDisconnecting = false;
        this.state.modalOpen = false;
        this.state.error = null;
        
        if (this.state.connectionTimeout) {
            clearTimeout(this.state.connectionTimeout);
            this.state.connectionTimeout = null;
        }
    }

    handleModalClosed() {
        this.state.modalOpen = false;
        
        if (this.state.isConnecting) {
            this.resetConnectionState();
            this.updateUI();
        } else if (this.state.isDisconnecting) {
            this.resetConnectionState();
            this.updateUI();
        }
        
        if (this.stopModalWatcher) {
            this.stopModalWatcher();
        }
        
        this.emit('modalClosed');
    }

    handleSignatureCompleted(data) {
        //console.log('RainbowKit: Signature completed, handling...');
    }

    handleSignatureRejected(error) {
        this.resetConnectionState();
        this.updateUI();
        this.emit('error', new Error('Signature was rejected by user'));
    }

    getChainById(chainId) {
        return this.config.chains.find(chain => chain.id === chainId) || this.config.chains[0];
    }

    on(event, callback) {
        if (this.listeners[event]) {
            this.listeners[event].push(callback);
        }
    }

    off(event, callback) {
        if (this.listeners[event]) {
            this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
        }
    }

    emit(event, data) {
        if (this.listeners[event]) {
            this.listeners[event].forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`Error in ${event} listener:`, error);
                }
            });
        }
    }

    async connect() {
        if (this.state.isConnecting || this.state.isDisconnecting) {
            return;
        }

        const now = Date.now();
        if (now - this.state.lastConnectionAttempt < 1000) {
            return;
        }

        if (this.state.isConnected) {
            return this.state.account;
        }

        try {
            this.resetConnectionState();
            
            this.state.isConnecting = true;
            this.state.error = null;
            this.state.lastConnectionAttempt = now;
            this.updateUI();

            if (this.startModalWatcher) {
                this.startModalWatcher();
            }

            this.state.connectionTimeout = setTimeout(() => {
                if (this.state.isConnecting) {
                    this.resetConnectionState();
                    this.updateUI();
                    setTimeout(() => {
                        window.location.reload();
                    }, 100);
                }
            }, 30000);

            if (this.walletConnectService) {
                await this.walletConnectService.connect();
            } else {
                throw new Error('WalletConnect service not available');
            }
        } catch (error) {
            console.error('RainbowKit: Connection failed:', error);
            
            if (error.message && (
                error.message.includes('User closed modal') ||
                error.message.includes('User rejected') ||
                error.message.includes('Modal closed')
            )) {
                this.handleModalClosed();
            } else {
                this.handleConnectionError(error);
            }
        }
    }

    handleConnectionError(error) {
        this.state.error = error;
        this.resetConnectionState();
        this.emit('error', error);
        this.updateUI();
        
        setTimeout(() => {
            window.location.reload();
        }, 100);
    }

    async disconnect() {
        if (this.state.isDisconnecting) {
            return;
        }

        try {
            this.state.isDisconnecting = true;
            this.updateUI();

            if (this.walletConnectService) {
                await this.walletConnectService.disconnect();
            }
        } catch (error) {
            console.error('RainbowKit: Disconnect failed:', error);
            this.emit('error', error);
        } finally {
            this.resetConnectionState();
            this.state.isConnected = false;
            this.state.account = null;
            this.state.chain = null;
            this.state.isDisconnecting = false;
            this.updateUI();
        }
    }

    async switchChain(chainId) {
        if (!this.state.isConnected) {
            throw new Error('Wallet not connected');
        }

        try {
            if (this.walletConnectService && this.walletConnectService.switchChain) {
                await this.walletConnectService.switchChain(chainId);
            } else {
                if (window.ethereum) {
                    await window.ethereum.request({
                        method: 'wallet_switchEthereumChain',
                        params: [{ chainId: `0x${chainId.toString(16)}` }]
                    });
                }
            }
        } catch (error) {
            console.error('RainbowKit: Chain switch failed:', error);
            this.emit('error', error);
            throw error;
        }
    }

    getAccount() {
        return this.state.account;
    }

    getChain() {
        return this.state.chain;
    }

    isConnected() {
        return this.state.isConnected;
    }

    isConnecting() {
        return this.state.isConnecting;
    }

    isDisconnecting() {
        return this.state.isDisconnecting;
    }

    getError() {
        return this.state.error;
    }

    isModalOpen() {
        return this.state.modalOpen;
    }

    updateUI() {
        const connectButtons = document.querySelectorAll('.connect-wallet-btn, .rainbow-connect-btn');
        connectButtons.forEach(btn => {
            if (this.state.isConnected && this.state.account) {
                const shortAddress = `${this.state.account.address.slice(0, 6)}...${this.state.account.address.slice(-4)}`;
                
                btn.innerHTML = `
                    <svg width="22" height="18" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M19.6399 11.7607V14.2008C19.6399 15.3054 18.7445 16.2008 17.6399 16.2008H3.39982C2.29527 16.2008 1.39985 15.3054 1.39982 14.2008L1.39948 3.80085C1.39944 2.69625 2.29488 1.80078 3.39948 1.80078H17.6399C18.7445 1.80078 19.6399 2.69621 19.6399 3.80078V6.1717M20.5999 11.7607H17.4799C16.0219 11.7607 14.8399 10.5787 14.8399 9.12066C14.8399 7.66263 16.0219 6.48067 17.4799 6.48067H20.5999V11.7607Z" stroke="white" stroke-width="2" stroke-linejoin="round"></path>
                    </svg>
                    <span>${shortAddress}</span>
                `;
                btn.classList.add('connected');
                btn.disabled = false;
                btn.title = 'Click to disconnect wallet';
            } else if (this.state.isConnecting) {
                btn.innerHTML = `
                    <svg width="22" height="18" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M19.6399 11.7607V14.2008C19.6399 15.3054 18.7445 16.2008 17.6399 16.2008H3.39982C2.29527 16.2008 1.39985 15.3054 1.39982 14.2008L1.39948 3.80085C1.39944 2.69625 2.29488 1.80078 3.39948 1.80078H17.6399C18.7445 1.80078 19.6399 2.69621 19.6399 3.80078V6.1717M20.5999 11.7607H17.4799C16.0219 11.7607 14.8399 10.5787 14.8399 9.12066C14.8399 7.66263 16.0219 6.48067 17.4799 6.48067H20.5999V11.7607Z" stroke="white" stroke-width="2" stroke-linejoin="round"></path>
                    </svg>
                    <span>Connecting...</span>
                `;
                btn.disabled = true;
                btn.title = 'Connecting to wallet...';
            } else if (this.state.isDisconnecting) {
                btn.innerHTML = `
                    <svg width="22" height="18" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M19.6399 11.7607V14.2008C19.6399 15.3054 18.7445 16.2008 17.6399 16.2008H3.39982C2.29527 16.2008 1.39985 15.3054 1.39982 14.2008L1.39948 3.80085C1.39944 2.69625 2.29488 1.80078 3.39948 1.80078H17.6399C18.7445 1.80078 19.6399 2.69621 19.6399 3.80078V6.1717M20.5999 11.7607H17.4799C16.0219 11.7607 14.8399 10.5787 14.8399 9.12066C14.8399 7.66263 16.0219 6.48067 17.4799 6.48067H20.5999V11.7607Z" stroke="white" stroke-width="2" stroke-linejoin="round"></path>
                    </svg>
                    <span>Disconnecting...</span>
                `;
                btn.disabled = true;
                btn.title = 'Disconnecting wallet...';
            } else {
                btn.innerHTML = `
                    <svg width="22" height="18" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M19.6399 11.7607V14.2008C19.6399 15.3054 18.7445 16.2008 17.6399 16.2008H3.39982C2.29527 16.2008 1.39985 15.3054 1.39982 14.2008L1.39948 3.80085C1.39944 2.69625 2.29488 1.80078 3.39948 1.80078H17.6399C18.7445 1.80078 19.6399 2.69621 19.6399 3.80078V6.1717M20.5999 11.7607H17.4799C16.0219 11.7607 14.8399 10.5787 14.8399 9.12066C14.8399 7.66263 16.0219 6.48067 17.4799 6.48067H20.5999V11.7607Z" stroke="white" stroke-width="2" stroke-linejoin="round"></path>
                    </svg>
                    <span>Connect wallet</span>
                `;
                btn.classList.remove('connected');
                btn.disabled = false;
                btn.title = 'Click to connect wallet';
            }
        });

        const chainIndicator = document.querySelector('.chain-indicator');
        if (chainIndicator && this.state.chain) {
            chainIndicator.textContent = this.state.chain.name;
            chainIndicator.style.display = 'block';
        }
    }

    formatAddress(address, start = 6, end = 4) {
        if (!address) return '';
        return `${address.slice(0, start)}...${address.slice(-end)}`;
    }

    formatBalance(balance, decimals = 18) {
        if (!balance) return '0';
        return (parseFloat(balance) / Math.pow(10, decimals)).toFixed(4);
    }

    getSupportedChains() {
        return this.config.chains;
    }

    isChainSupported(chainId) {
        return this.config.chains.some(chain => chain.id === chainId);
    }

    isFullyAuthenticated() {
        if (!this.state.isConnected || !this.state.account) {
            return false;
        }
        
        const sessionId = this.getCookie('session_id');
        if (!sessionId) {
            return false;
        }
        
        const authenticatedAddress = localStorage.getItem('authenticated_address');
        if (!authenticatedAddress || authenticatedAddress !== this.state.account.address) {
            return false;
        }
        
        return true;
    }

    getCookie(name) {
        const value = `; ${document.cookie}`;
        const parts = value.split(`; ${name}=`);
        if (parts.length === 2) {
            return parts.pop().split(';').shift();
        }
        return null;
    }

    forceReset() {
        this.resetConnectionState();
        this.state.isConnected = false;
        this.state.account = null;
        this.state.chain = null;
        this.updateUI();
    }

    forceResetConnection() {
        this.state.isConnecting = false;
        this.state.isDisconnecting = false;
        this.state.modalOpen = false;
        this.state.error = null;
        
        if (this.state.connectionTimeout) {
            clearTimeout(this.state.connectionTimeout);
            this.state.connectionTimeout = null;
        }
        
        if (this.stopModalWatcher) {
            this.stopModalWatcher();
        }
        
        this.updateUI();
    }

    retryTwitterAuth() {
        if (this.state.isConnected && this.state.account) {
            if (typeof showTwitterModal === 'function') {
                showTwitterModal();
            }
        }
    }

    forceReinitialize() {
        this.resetConnectionState();
        this.state.isConnected = false;
        this.state.account = null;
        this.state.chain = null;
        
        if (this.walletConnectService) {
            try {
                this.walletConnectService.disconnect();
            } catch (e) {
                //console.log('Error disconnecting old service:', e);
            }
        }
        
        if (typeof WalletConnectService !== 'undefined') {
            this.walletConnectService = new WalletConnectService({
                projectId: this.config.projectId,
                metadata: {
                    name: 'ZeroPad',
                    description: 'ZeroPad Platform with Rainbow Kit',
                    url: 'https://zeropad.meme',
                    icons: ['https://zeropad.meme/icon.png']
                },
                ...this.config.walletConnectOptions
            });
            this.setupWalletConnectListeners();
        }
        
        this.updateUI();
    }
}

window.RainbowKitVanilla = RainbowKitVanilla;

window.resetRainbowKitConnection = function() {
    if (window.rainbowKit) {
        window.rainbowKit.forceResetConnection();
    }
};

window.retryTwitterAuth = function() {
    if (window.rainbowKit) {
        window.rainbowKit.retryTwitterAuth();
    }
};

window.forceReinitializeRainbowKit = function() {
    if (window.rainbowKit) {
        window.rainbowKit.forceReinitialize();
    }
}; 