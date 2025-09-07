# 🚨 Emergency Relief Supply Chain Network

Welcome to a decentralized blockchain solution for real-time supply chain mapping during emergencies! This project uses the Stacks blockchain and Clarity smart contracts to enable international relief organizations, governments, and suppliers to coordinate aid without silos, ensuring transparent tracking, efficient distribution, and verifiable deliveries in crises like natural disasters or humanitarian emergencies.

## ✨ Features

🌍 Real-time mapping of supply chains across borders  
📡 Immutable logging of supply movements and deliveries  
🤝 Decentralized coordination for requests and allocations  
🔍 Verifiable audits to prevent fraud and duplication  
🚀 Emergency-specific activation for focused relief efforts  
🔒 Secure registration for participants and assets  
📊 On-chain analytics for resource optimization  
✅ Incentive mechanisms to encourage timely participation  

## 🛠 How It Works

This project leverages 8 smart contracts written in Clarity to create a robust, tamper-proof system. Here's a high-level overview of the contracts and their roles:

1. **OrganizationRegistry.clar**: Registers participating organizations (e.g., NGOs, suppliers, governments) with verified identities and roles. Ensures only authorized entities can interact with the network.
2. **EmergencyDeclaration.clar**: Allows authorized users to declare and activate an emergency event, defining parameters like location, duration, and required supplies. This triggers the network for a specific crisis.
3. **AssetCatalog.clar**: Maintains a catalog of supply types (e.g., food, medicine, tents) with standardized hashes for easy tracking and interoperability.
4. **SupplyLogging.clar**: Logs supply chain events such as item creation, shipment, and receipt. Each event is timestamped and linked to geolocation data via oracles.
5. **RequestCoordination.clar**: Handles requests for supplies from relief coordinators, matching them to available resources and automating allocations based on priority rules.
6. **DeliveryVerification.clar**: Enables on-site verifiers to confirm deliveries using proofs (e.g., QR codes or oracle-fed data), updating the chain with success/failure status.
7. **AuditTrail.clar**: Provides query functions for auditing the entire supply chain history, generating reports on efficiency and detecting anomalies.
8. **IncentiveToken.clar**: Manages a utility token system to reward participants for timely logging, verifications, or contributions, using STX for staking and payouts.

**For Relief Coordinators**  
- Declare an emergency using EmergencyDeclaration.clar.  
- Submit supply requests via RequestCoordination.clar.  
- Monitor real-time mappings through SupplyLogging.clar queries.  

**For Suppliers and Logistics Providers**  
- Register assets in AssetCatalog.clar.  
- Log shipments and updates in SupplyLogging.clar.  
- Earn incentives via IncentiveToken.clar for efficient deliveries.  

**For Verifiers and Auditors**  
- Confirm receipts with DeliveryVerification.clar.  
- Use AuditTrail.clar to review chains and ensure no silos or fraud.  

That's it! Deploy these contracts on Stacks for a transparent, real-time network that breaks down barriers in emergency relief.