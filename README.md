# Smart Contract-Based Health Insurance Claim Adjudication

A decentralized health insurance claim processing system built on the Stacks blockchain using Clarity smart contracts. This system automates claim adjudication, ensures transparency, reduces fraud, and provides immutable audit trails for all insurance operations.

## Overview

This project implements a comprehensive health insurance management system with four core smart contracts:

1. **health-insurance-policy** - Manages insurance policies, coverage terms, premiums, and policyholder information
2. **claims-management** - Handles claim submission, tracking, documentation, and claim lifecycle
3. **claims-adjudication** - Implements automated claim evaluation logic, approval/denial decisions, and payment processing
4. **provider-registry** - Maintains a registry of verified healthcare providers with credentials and authorization status

## Features

### Policy Management
- Create and manage insurance policies with customizable coverage terms
- Track premium payments and policy status
- Define coverage limits and deductibles
- Manage policyholder information securely

### Claims Processing
- Submit insurance claims with supporting documentation
- Track claim status throughout the lifecycle
- Link claims to specific policies and providers
- Maintain immutable claim history

### Automated Adjudication
- Evaluate claims against policy terms automatically
- Apply business rules for approval/denial decisions
- Calculate payment amounts based on coverage
- Process payments to providers or policyholders

### Provider Management
- Register and verify healthcare providers
- Track provider credentials and authorization status
- Maintain provider network information
- Enable provider-specific claim submissions

## Prerequisites

- [Clarinet](https://github.com/hirosystems/clarinet) - v2.0.0 or higher
- [Node.js](https://nodejs.org/) - v18.0.0 or higher
- [Git](https://git-scm.com/)

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd Smart-Contract-Based-Health-Insurance-Claim-Adjudication
```

2. Install dependencies:
```bash
npm install
```

## Development

### Creating Contracts

Contracts are created using Clarinet CLI:

```bash
clarinet contract new <contract-name>
```

### Checking Contracts

Validate contract syntax:

```bash
clarinet check
```

### Running Tests

Execute the test suite:

```bash
clarinet test
```

Or using npm:

```bash
npm test
```

## Project Structure

```
.
├── contracts/               # Clarity smart contracts
│   ├── health-insurance-policy.clar
│   ├── claims-management.clar
│   ├── claims-adjudication.clar
│   └── provider-registry.clar
├── tests/                   # Test files
│   ├── health-insurance-policy.test.ts
│   ├── claims-management.test.ts
│   ├── claims-adjudication.test.ts
│   └── provider-registry.test.ts
├── settings/                # Network configurations
│   ├── Devnet.toml
│   ├── Testnet.toml
│   └── Mainnet.toml
├── Clarinet.toml           # Clarinet configuration
├── package.json            # Node.js dependencies
└── README.md               # This file
```

## Smart Contract Architecture

### health-insurance-policy
- Manages policy creation and lifecycle
- Tracks coverage details and limits
- Handles premium payment tracking
- Validates policy status and coverage

### claims-management
- Processes claim submissions
- Maintains claim documentation
- Tracks claim status updates
- Links claims to policies and providers

### claims-adjudication
- Evaluates claims against policy terms
- Applies automated decision rules
- Calculates payment amounts
- Executes payment transactions

### provider-registry
- Registers healthcare providers
- Verifies provider credentials
- Manages provider authorization status
- Maintains provider network data

## Security Considerations

- All contracts use Clarity's built-in security features
- Input validation on all public functions
- Access control for administrative operations
- Immutable audit trails for all transactions
- Gas-efficient operations throughout

## Testing

Comprehensive test coverage includes:
- Unit tests for all contract functions
- Integration tests for cross-contract interactions
- Edge case and error condition testing
- Gas cost analysis

## Deployment

### Devnet Deployment
```bash
clarinet integrate
```

### Testnet Deployment
```bash
clarinet deploy --testnet
```

### Mainnet Deployment
```bash
clarinet deploy --mainnet
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## License

This project is licensed under the MIT License.

## Contact

For questions or support, please open an issue in the repository.

## Acknowledgments

- Built with Clarinet and the Stacks blockchain
- Following Clarity best practices and SIP standards
- Designed for security, transparency, and efficiency
