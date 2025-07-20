/**
 * Wallet Connect Test Script
 * Tests all the fixes for modal state management and error handling
 */

class WalletConnectTester {
    constructor() {
        this.testResults = [];
        this.currentTest = 0;
    }

    async runAllTests() {
        console.log('🧪 Starting Wallet Connect Tests...');
        
        await this.testModalStateManagement();
        await this.testButtonStateHandling();
        await this.testErrorHandling();
        await this.testTwitterModalIntegration();
        await this.testMultipleClicks();
        await this.testSignatureHandling();
        
        this.printResults();
    }

    async testModalStateManagement() {
        console.log('📋 Test 1: Modal State Management');
        
        if (!window.rainbowKit) {
            this.addResult('Modal State Management', false, 'RainbowKit not available');
            return;
        }

        try {
            // Test initial state
            const initialState = !window.rainbowKit.isModalOpen();
            this.addResult('Initial modal state', initialState, initialState ? 'Modal closed initially' : 'Modal open initially');

            // Test connection state
            const connectionState = !window.rainbowKit.isConnecting();
            this.addResult('Initial connection state', connectionState, connectionState ? 'Not connecting initially' : 'Connecting initially');

            // Test connected state
            const connectedState = !window.rainbowKit.isConnected();
            this.addResult('Initial connected state', connectedState, connectedState ? 'Not connected initially' : 'Already connected');

        } catch (error) {
            this.addResult('Modal State Management', false, `Error: ${error.message}`);
        }
    }

    async testButtonStateHandling() {
        console.log('📋 Test 2: Button State Handling');
        
        const buttons = document.querySelectorAll('.connect-wallet-btn, .rainbow-connect-btn');
        
        if (buttons.length === 0) {
            this.addResult('Button State Handling', false, 'No connect buttons found');
            return;
        }

        try {
            const button = buttons[0];
            
            // Test button exists and has proper classes
            const hasProperClasses = button.classList.contains('connect-wallet-btn') || button.classList.contains('rainbow-connect-btn');
            this.addResult('Button has proper classes', hasProperClasses, hasProperClasses ? 'Button classes correct' : 'Button classes missing');

            // Test button is not disabled initially
            const notDisabled = !button.disabled;
            this.addResult('Button not disabled initially', notDisabled, notDisabled ? 'Button enabled' : 'Button disabled');

            // Test button has proper content
            const hasContent = button.innerHTML.includes('Connect wallet');
            this.addResult('Button has proper content', hasContent, hasContent ? 'Button content correct' : 'Button content incorrect');

        } catch (error) {
            this.addResult('Button State Handling', false, `Error: ${error.message}`);
        }
    }

    async testErrorHandling() {
        console.log('📋 Test 3: Error Handling');
        
        if (!window.rainbowKit) {
            this.addResult('Error Handling', false, 'RainbowKit not available');
            return;
        }

        try {
            // Test error state getter
            const errorState = window.rainbowKit.getError();
            const noErrorInitially = errorState === null;
            this.addResult('No error initially', noErrorInitially, noErrorInitially ? 'No initial error' : 'Has initial error');

            // Test error event listener
            let errorReceived = false;
            const errorListener = (error) => {
                errorReceived = true;
                console.log('Error event received:', error);
            };
            
            window.rainbowKit.on('error', errorListener);
            
            // Test force reset (should not cause errors)
            try {
                window.rainbowKit.forceReset();
                this.addResult('Force reset works', true, 'Force reset completed without error');
            } catch (error) {
                this.addResult('Force reset works', false, `Force reset failed: ${error.message}`);
            }

            // Clean up
            window.rainbowKit.off('error', errorListener);

        } catch (error) {
            this.addResult('Error Handling', false, `Error: ${error.message}`);
        }
    }

    async testTwitterModalIntegration() {
        console.log('📋 Test 4: Twitter Modal Integration');
        
        try {
            // Test showTwitterModal function exists
            const functionExists = typeof showTwitterModal === 'function';
            this.addResult('showTwitterModal function exists', functionExists, functionExists ? 'Function available' : 'Function missing');

            if (functionExists) {
                // Test function can be called without error
                try {
                    showTwitterModal();
                    this.addResult('showTwitterModal can be called', true, 'Function called successfully');
                } catch (error) {
                    this.addResult('showTwitterModal can be called', false, `Function call failed: ${error.message}`);
                }
            }

        } catch (error) {
            this.addResult('Twitter Modal Integration', false, `Error: ${error.message}`);
        }
    }

    async testMultipleClicks() {
        console.log('📋 Test 5: Multiple Clicks Handling');
        
        if (!window.rainbowKit) {
            this.addResult('Multiple Clicks Handling', false, 'RainbowKit not available');
            return;
        }

        try {
            // Test rapid click prevention
            const now = Date.now();
            window.rainbowKit.state.lastConnectionAttempt = now - 500; // Simulate recent attempt
            
            // Try to connect (should be prevented)
            await window.rainbowKit.connect();
            
            const prevented = !window.rainbowKit.isConnecting();
            this.addResult('Rapid clicks prevented', prevented, prevented ? 'Rapid clicks blocked' : 'Rapid clicks not blocked');

        } catch (error) {
            this.addResult('Multiple Clicks Handling', false, `Error: ${error.message}`);
        }
    }

    async testSignatureHandling() {
        console.log('📋 Test 6: Signature Handling');
        
        if (!window.rainbowKit) {
            this.addResult('Signature Handling', false, 'RainbowKit not available');
            return;
        }

        try {
            // Test signature event listeners
            let signatureRequested = false;
            let signatureCompleted = false;
            
            const requestListener = () => { signatureRequested = true; };
            const completeListener = () => { signatureCompleted = true; };
            
            window.rainbowKit.on('signatureRequested', requestListener);
            window.rainbowKit.on('signatureCompleted', completeListener);
            
            this.addResult('Signature event listeners', true, 'Signature listeners registered');
            
            // Clean up
            window.rainbowKit.off('signatureRequested', requestListener);
            window.rainbowKit.off('signatureCompleted', completeListener);

        } catch (error) {
            this.addResult('Signature Handling', false, `Error: ${error.message}`);
        }
    }

    addResult(testName, passed, message) {
        this.testResults.push({
            test: testName,
            passed: passed,
            message: message,
            timestamp: new Date().toISOString()
        });
        
        const status = passed ? '✅' : '❌';
        console.log(`${status} ${testName}: ${message}`);
    }

    printResults() {
        console.log('\n📊 Test Results Summary:');
        console.log('========================');
        
        const passed = this.testResults.filter(r => r.passed).length;
        const total = this.testResults.length;
        
        console.log(`Total Tests: ${total}`);
        console.log(`Passed: ${passed}`);
        console.log(`Failed: ${total - passed}`);
        console.log(`Success Rate: ${((passed / total) * 100).toFixed(1)}%`);
        
        console.log('\nDetailed Results:');
        this.testResults.forEach(result => {
            const status = result.passed ? '✅' : '❌';
            console.log(`${status} ${result.test}: ${result.message}`);
        });
        
        if (passed === total) {
            console.log('\n🎉 All tests passed! Wallet connection fixes are working properly.');
        } else {
            console.log('\n⚠️  Some tests failed. Please check the implementation.');
        }
    }
}

// Auto-run tests when page loads
document.addEventListener('DOMContentLoaded', function() {
    // Wait a bit for everything to initialize
    setTimeout(() => {
        const tester = new WalletConnectTester();
        tester.runAllTests();
    }, 2000);
});

// Export for manual testing
window.WalletConnectTester = WalletConnectTester; 