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
        this.connectionRetryCount = 0;
        this.maxRetries = 3;
        this.retryDelay = 1000;
        
        this.init();
    }

    init() {
        console.log('RainbowKit: Initializing...');
        
        // Initialize WalletConnect service
        if (typeof WalletConnectService !== 'undefined') {
            console.log('RainbowKit: WalletConnectService found, creating instance...');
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
            console.log('RainbowKit: Initialization complete');
        } else {
            console.error('WalletConnectService not found. Make sure wallet-connect-service.js is loaded.');
        }
    }

    setupWalletConnectListeners() {
        if (!this.walletConnectService) return;

        this.walletConnectService.on('connected', async (data) => {
            console.log('RainbowKit: Wallet connected:', data);
            this.resetConnectionState();
            this.state.isConnected = true;
            this.state.account = {
                address: data.address,
                connector: 'walletconnect'
            };
            this.state.chain = this.getChainById(data.chainId || 1);
            
            this.emit('connect', this.state.account);
            this.updateUI();
            
            // Handle post-connection flow (Twitter modal, etc.)
            this.handlePostConnection();
        });

        this.walletConnectService.on('disconnected', () => {
            console.log('RainbowKit: Wallet disconnected');
            this.resetConnectionState();
            this.emit('disconnect');
            this.updateUI();
        });

        this.walletConnectService.on('accountChanged', async (account) => {
            console.log('RainbowKit: Account changed:', account);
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
            console.log('RainbowKit: Chain changed:', chain);
            this.state.chain = this.getChainById(chain.chainId);
            this.emit('chainChanged', this.state.chain);
            this.updateUI();
        });

        this.walletConnectService.on('modalClosed', () => {
            console.log('RainbowKit: Modal closed');
            this.handleModalClosed();
        });

        // Add signature event listeners
        this.walletConnectService.on('signatureRequested', (data) => {
            console.log('RainbowKit: Signature requested:', data);
            this.emit('signatureRequested', data);
        });

        this.walletConnectService.on('signatureCompleted', (data) => {
            console.log('RainbowKit: Signature completed:', data);
            this.emit('signatureCompleted', data);
            this.handleSignatureCompleted(data);
        });

        this.walletConnectService.on('signatureRejected', (error) => {
            console.log('RainbowKit: Signature rejected:', error);
            this.handleSignatureRejected(error);
        });
    }

    setupModalWatchers() {
        // Watch for modal state changes
        let modalCheckInterval;
        
        const startModalWatcher = () => {
            // Clear any existing interval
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
                        console.log('RainbowKit: Modal opened (detected)');
                    } else if (!isVisible && this.state.modalOpen) {
                        this.state.modalOpen = false;
                        console.log('RainbowKit: Modal closed (detected)');
                        this.handleModalClosed();
                    }
                } else {
                    // Modal element not found, but we were tracking it as open
                    if (this.state.modalOpen) {
                        console.log('RainbowKit: Modal element not found, assuming closed');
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

        // Start watching when connecting
        this.on('connect', () => stopModalWatcher());
        this.on('disconnect', () => stopModalWatcher());
        
        // Store watcher functions for external use
        this.startModalWatcher = startModalWatcher;
        this.stopModalWatcher = stopModalWatcher;
    }

    setupGlobalEventListeners() {
        // Listen for escape key to detect modal closure
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.state.isConnecting) {
                console.log('RainbowKit: Escape key pressed during connection');
                setTimeout(() => {
                    // Check if modal is still visible
                    const modal = document.querySelector('[data-testid="w3m-modal"]');
                    if (!modal || modal.style.display === 'none' || modal.classList.contains('w3m-hidden') || modal.offsetParent === null) {
                        console.log('RainbowKit: Modal closed by escape key, resetting state');
                        this.handleModalClosed();
                    }
                }, 200);
            }
        });

        // Listen for clicks outside modal to detect closure
        document.addEventListener('click', (e) => {
            if (this.state.isConnecting) {
                const isModalClick = e.target.closest('[data-testid="w3m-modal"]');
                if (!isModalClick) {
                    setTimeout(() => {
                        const modal = document.querySelector('[data-testid="w3m-modal"]');
                        if (!modal || modal.style.display === 'none' || modal.classList.contains('w3m-hidden') || modal.offsetParent === null) {
                            console.log('RainbowKit: Modal closed by outside click, resetting state');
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
        this.connectionRetryCount = 0;
        
        if (this.state.connectionTimeout) {
            clearTimeout(this.state.connectionTimeout);
            this.state.connectionTimeout = null;
        }
    }

    handleModalClosed() {
        console.log('RainbowKit: Handling modal closed');
        this.state.modalOpen = false;
        
        // Always reset connection state when modal is closed
        if (this.state.isConnecting) {
            console.log('RainbowKit: Modal closed during connection, resetting state');
            this.resetConnectionState();
            this.updateUI();
        } else if (this.state.isDisconnecting) {
            console.log('RainbowKit: Modal closed during disconnection, resetting state');
            this.resetConnectionState();
            this.updateUI();
        }
        
        // Stop modal watcher when modal is closed
        if (this.stopModalWatcher) {
            this.stopModalWatcher();
        }
        
        this.emit('modalClosed');
    }

    handlePostConnection() {
        console.log('RainbowKit: Handling post-connection flow');
        
        // Check if we need to show Twitter modal
        if (typeof showTwitterModal === 'function') {
            console.log('RainbowKit: Showing Twitter modal');
            setTimeout(() => {
                showTwitterModal();
            }, 500); // Small delay to ensure wallet modal is fully closed
        }
    }

    handleSignatureCompleted(data) {
        console.log('RainbowKit: Signature completed, handling...');
        // Handle successful signature - could trigger Twitter modal or other actions
        this.handlePostConnection();
    }

    handleSignatureRejected(error) {
        console.log('RainbowKit: Signature rejected, resetting state');
        this.resetConnectionState();
        this.updateUI();
        this.emit('error', new Error('Signature was rejected by user'));
    }

    getChainById(chainId) {
        return this.config.chains.find(chain => chain.id === chainId) || this.config.chains[0];
    }

    // Event system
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

    // Connection methods with improved error handling
    async connect() {
        // Prevent multiple simultaneous connection attempts
        if (this.state.isConnecting || this.state.isDisconnecting) {
            console.log('RainbowKit: Connection already in progress, ignoring request');
            return;
        }

        // Prevent rapid reconnection attempts
        const now = Date.now();
        if (now - this.state.lastConnectionAttempt < 1000) {
            console.log('RainbowKit: Connection attempt too soon, ignoring');
            return;
        }

        if (this.state.isConnected) {
            console.log('RainbowKit: Already connected');
            return this.state.account;
        }

        try {
            this.state.isConnecting = true;
            this.state.error = null;
            this.state.lastConnectionAttempt = now;
            this.updateUI();

            // Start modal watcher
            if (this.startModalWatcher) {
                this.startModalWatcher();
            }

            // Set connection timeout
            this.state.connectionTimeout = setTimeout(() => {
                if (this.state.isConnecting) {
                    console.log('RainbowKit: Connection timeout');
                    this.handleConnectionError(new Error('Connection timeout'));
                }
            }, 30000); // 30 second timeout

            if (this.walletConnectService) {
                await this.walletConnectService.connect();
            } else {
                throw new Error('WalletConnect service not available');
            }
        } catch (error) {
            console.error('RainbowKit: Connection failed:', error);
            
            // Check if this is a modal closure error
            if (error.message && (
                error.message.includes('User closed modal') ||
                error.message.includes('User rejected') ||
                error.message.includes('Modal closed')
            )) {
                console.log('RainbowKit: Modal was closed by user, resetting state');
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
        
        // Auto-retry logic for certain errors
        if (this.connectionRetryCount < this.maxRetries && 
            (error.message.includes('User closed modal') || 
             error.message.includes('User rejected') ||
             error.message.includes('timeout'))) {
            
            this.connectionRetryCount++;
            console.log(`RainbowKit: Retrying connection (${this.connectionRetryCount}/${this.maxRetries})`);
            
            setTimeout(() => {
                this.connect();
            }, this.retryDelay * this.connectionRetryCount);
        }
    }

    async disconnect() {
        if (this.state.isDisconnecting) {
            console.log('RainbowKit: Already disconnecting');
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
            this.state.isDisconnecting = false;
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
                // Fallback: try to switch using ethereum provider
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

    // State getters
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

    // UI methods with improved state management
    updateUI() {
        // Update connect button text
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

        // Update chain indicator if exists
        const chainIndicator = document.querySelector('.chain-indicator');
        if (chainIndicator && this.state.chain) {
            chainIndicator.textContent = this.state.chain.name;
            chainIndicator.style.display = 'block';
        }
    }

    // Utility methods
    formatAddress(address, start = 6, end = 4) {
        if (!address) return '';
        return `${address.slice(0, start)}...${address.slice(-end)}`;
    }

    formatBalance(balance, decimals = 18) {
        if (!balance) return '0';
        return (parseFloat(balance) / Math.pow(10, decimals)).toFixed(4);
    }

    // Get supported chains
    getSupportedChains() {
        return this.config.chains;
    }

    // Check if chain is supported
    isChainSupported(chainId) {
        return this.config.chains.some(chain => chain.id === chainId);
    }

    // Force reset state (for debugging/testing)
    forceReset() {
        console.log('RainbowKit: Force resetting state');
        this.resetConnectionState();
        this.state.isConnected = false;
        this.state.account = null;
        this.state.chain = null;
        this.updateUI();
    }

    // Force reset connection state (for modal closure issues)
    forceResetConnection() {
        console.log('RainbowKit: Force resetting connection state');
        this.state.isConnecting = false;
        this.state.isDisconnecting = false;
        this.state.modalOpen = false;
        this.state.error = null;
        this.connectionRetryCount = 0;
        
        if (this.state.connectionTimeout) {
            clearTimeout(this.state.connectionTimeout);
            this.state.connectionTimeout = null;
        }
        
        if (this.stopModalWatcher) {
            this.stopModalWatcher();
        }
        
        this.updateUI();
    }
}

// Global instance
window.RainbowKitVanilla = RainbowKitVanilla;

// Global helper function to reset connection state
window.resetRainbowKitConnection = function() {
    if (window.rainbowKit) {
        window.rainbowKit.forceResetConnection();
    }
}; 